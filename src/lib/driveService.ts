export class DriveAuthExpiredError extends Error {
  constructor(
    message = 'Izin Google Drive telah kedaluwarsa. Silakan masuk ulang dengan Google.'
  ) {
    super(message);
    this.name = 'DriveAuthExpiredError';
  }
}

interface DriveFileResponse {
  id: string;
  name: string;
  webViewLink?: string;
  mimeType?: string;
}

function escapeDriveQuery(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

async function parseDriveErrorMessage(
  res: Response,
  actionLabel: string
): Promise<string> {
  const raw = await res.text().catch(() => '');
  let reason = '';
  let apiMessage = '';
  try {
    const parsed = JSON.parse(raw) as {
      error?: {
        message?: string;
        errors?: { reason?: string; message?: string }[];
      };
    };
    apiMessage = parsed.error?.message || '';
    reason = parsed.error?.errors?.[0]?.reason || '';
  } catch {
    apiMessage = raw;
  }

  if (
    reason === 'storageQuotaExceeded' ||
    apiMessage.toLowerCase().includes('storage quota has been exceeded')
  ) {
    return 'Penyimpanan Google Drive akun ini sudah penuh (melebihi kuota 15 GB bersama Gmail & Google Photos). Kosongkan file/Sampah di drive.google.com, photos.google.com, atau Gmail, lalu coba unggah kembali. Sementara itu, Anda tetap bisa menekan "Simpan Draf" dan "Unduh PDF".';
  }
  if (
    reason === 'rateLimitExceeded' ||
    reason === 'userRateLimitExceeded'
  ) {
    return 'Terlalu banyak permintaan ke Google Drive dalam waktu singkat. Tunggu beberapa detik lalu coba lagi.';
  }
  if (reason === 'accessNotConfigured') {
    return 'Google Drive API belum diaktifkan pada proyek Google Cloud aplikasi ini.';
  }
  if (res.status === 403 && reason === 'insufficientFilePermissions') {
    return 'Aplikasi tidak memiliki izin untuk mengubah file atau folder tersebut di Google Drive.';
  }
  return `${actionLabel}: ${apiMessage || `kode ${res.status}`}`;
}

async function driveFetch(
  url: string,
  accessToken: string,
  init?: RequestInit
): Promise<Response> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init?.headers ?? {}),
    },
  });

  if (res.status === 401) {
    throw new DriveAuthExpiredError();
  }
  return res;
}

export async function findOrCreateFolder(
  accessToken: string,
  folderName: string,
  parentId?: string
): Promise<{ id: string; webViewLink: string }> {
  const parentClause = parentId
    ? ` and '${escapeDriveQuery(parentId)}' in parents`
    : " and 'root' in parents";
  const q = `mimeType='application/vnd.google-apps.folder' and name='${escapeDriveQuery(
    folderName
  )}' and trashed=false${parentClause}`;

  const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
    q
  )}&fields=files(id,name,webViewLink)&pageSize=5`;

  const searchRes = await driveFetch(searchUrl, accessToken);
  if (!searchRes.ok) {
    throw new Error(
      await parseDriveErrorMessage(searchRes, 'Gagal mencari folder Google Drive')
    );
  }

  const searchData = (await searchRes.json()) as { files?: DriveFileResponse[] };
  if (searchData.files && searchData.files.length > 0) {
    const found = searchData.files[0];
    return {
      id: found.id,
      webViewLink:
        found.webViewLink || `https://drive.google.com/drive/folders/${found.id}`,
    };
  }

  const metadata: Record<string, unknown> = {
    name: folderName,
    mimeType: 'application/vnd.google-apps.folder',
  };
  if (parentId) {
    metadata.parents = [parentId];
  }

  const createRes = await driveFetch(
    'https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink',
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(metadata),
    }
  );

  if (!createRes.ok) {
    throw new Error(
      await parseDriveErrorMessage(createRes, `Gagal membuat folder "${folderName}"`)
    );
  }

  const created = (await createRes.json()) as DriveFileResponse;
  return {
    id: created.id,
    webViewLink:
      created.webViewLink || `https://drive.google.com/drive/folders/${created.id}`,
  };
}

export async function uploadOrUpdatePdfInDrive(
  accessToken: string,
  params: {
    folderId: string;
    fileName: string;
    pdfBlob: Blob;
    existingFileId?: string;
  }
): Promise<{ fileId: string; fileName: string; webViewLink: string }> {
  const { folderId, fileName, pdfBlob } = params;
  let targetFileId = params.existingFileId;

  // Verify existing file still exists & isn't trashed
  if (targetFileId) {
    const checkRes = await driveFetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
        targetFileId
      )}?fields=id,trashed`,
      accessToken
    );
    if (checkRes.status === 404) {
      targetFileId = undefined;
    } else if (checkRes.ok) {
      const checkJson = (await checkRes.json()) as { id: string; trashed?: boolean };
      if (checkJson.trashed) {
        targetFileId = undefined;
      }
    }
  }

  // Fallback search by exact name inside month folder so regenerate never creates duplicates
  if (!targetFileId) {
    const q = `name='${escapeDriveQuery(fileName)}' and '${escapeDriveQuery(
      folderId
    )}' in parents and trashed=false`;
    const findRes = await driveFetch(
      `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
        q
      )}&fields=files(id,name,webViewLink)&pageSize=1`,
      accessToken
    );
    if (findRes.ok) {
      const foundData = (await findRes.json()) as { files?: DriveFileResponse[] };
      if (foundData.files && foundData.files.length > 0) {
        targetFileId = foundData.files[0].id;
      }
    }
  }

  const boundary = `sikap_dander_${Date.now()}`;
  const metadata = targetFileId
    ? { name: fileName, mimeType: 'application/pdf' }
    : { name: fileName, mimeType: 'application/pdf', parents: [folderId] };

  const metaPart = new TextEncoder().encode(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(
      metadata
    )}\r\n--${boundary}\r\nContent-Type: application/pdf\r\n\r\n`
  );
  const fileBytes = new Uint8Array(await pdfBlob.arrayBuffer());
  const closePart = new TextEncoder().encode(`\r\n--${boundary}--`);

  const multipartBody = new Uint8Array(
    metaPart.byteLength + fileBytes.byteLength + closePart.byteLength
  );
  multipartBody.set(metaPart, 0);
  multipartBody.set(fileBytes, metaPart.byteLength);
  multipartBody.set(closePart, metaPart.byteLength + fileBytes.byteLength);

  const uploadUrl = targetFileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(
        targetFileId
      )}?uploadType=multipart&fields=id,name,webViewLink`
    : `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink`;

  const uploadRes = await driveFetch(uploadUrl, accessToken, {
    method: targetFileId ? 'PATCH' : 'POST',
    headers: {
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body: multipartBody,
  });

  if (!uploadRes.ok) {
    throw new Error(
      await parseDriveErrorMessage(uploadRes, 'Gagal mengunggah PDF ke Google Drive')
    );
  }

  const result = (await uploadRes.json()) as DriveFileResponse;
  return {
    fileId: result.id,
    fileName: result.name,
    webViewLink:
      result.webViewLink || `https://drive.google.com/file/d/${result.id}/view`,
  };
}

export async function setFolderAnyoneCanView(
  accessToken: string,
  folderId: string
): Promise<string> {
  let alreadyShared = false;
  try {
    const listRes = await driveFetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
        folderId
      )}/permissions?fields=permissions(type,role)`,
      accessToken
    );
    if (listRes.ok) {
      const data = (await listRes.json()) as {
        permissions?: { type?: string; role?: string }[];
      };
      alreadyShared = Boolean(
        data.permissions?.some(
          (p) =>
            p.type === 'anyone' &&
            (p.role === 'reader' || p.role === 'commenter' || p.role === 'writer')
        )
      );
    }
  } catch (err) {
    if (err instanceof DriveAuthExpiredError) throw err;
  }

  if (!alreadyShared) {
    const permRes = await driveFetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
        folderId
      )}/permissions`,
      accessToken,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role: 'reader',
          type: 'anyone',
        }),
      }
    );

    if (!permRes.ok) {
      throw new Error(
        await parseDriveErrorMessage(permRes, 'Gagal mengatur izin berbagi folder Drive')
      );
    }
  }

  const infoRes = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
      folderId
    )}?fields=id,webViewLink`,
    accessToken
  );
  if (infoRes.ok) {
    const info = (await infoRes.json()) as DriveFileResponse;
    return info.webViewLink || `https://drive.google.com/drive/folders/${folderId}`;
  }
  return `https://drive.google.com/drive/folders/${folderId}`;
}
