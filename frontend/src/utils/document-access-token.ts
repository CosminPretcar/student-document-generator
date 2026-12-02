const ACCESS_TOKEN_KEY_PREFIX = 'student-document-access:';

function storageKey(documentId: string): string {
  return `${ACCESS_TOKEN_KEY_PREFIX}${documentId}`;
}

export function storeDocumentAccessToken(
  documentId: string,
  accessToken: string,
): void {
  if (!accessToken) throw new Error('The server did not provide document access.');
  window.sessionStorage.setItem(storageKey(documentId), accessToken);
}

export function getDocumentAccessToken(documentId: string): string | null {
  try {
    return window.sessionStorage.getItem(storageKey(documentId));
  } catch {
    return null;
  }
}

export function removeDocumentAccessToken(documentId: string): void {
  window.sessionStorage.removeItem(storageKey(documentId));
}
