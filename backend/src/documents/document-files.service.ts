import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';

@Injectable()
export class DocumentFilesService {
  private readonly uploadsRoot: string;

  constructor(projectRoot: string = process.cwd()) {
    this.uploadsRoot = resolve(projectRoot, 'uploads');
  }

  createDocumentPath(): string {
    return `uploads/documents/${randomUUID()}.pdf`;
  }

  createSignaturePath(extension: 'png' | 'jpg'): string {
    return `uploads/signatures/${randomUUID()}.${extension}`;
  }

  createTemporaryPath(directory: 'documents' | 'signatures'): string {
    return `uploads/${directory}/.${randomUUID()}.tmp`;
  }

  resolvePath(relativePath: string): string {
    if (isAbsolute(relativePath) || relativePath.includes('\0')) {
      throw new Error('Stored file path is invalid');
    }

    const absolutePath = resolve(this.uploadsRoot, relativePath.replace(/^uploads[\\/]/, ''));
    const pathFromRoot = relative(this.uploadsRoot, absolutePath);

    if (
      pathFromRoot === '' ||
      pathFromRoot === '..' ||
      pathFromRoot.startsWith(`..${sep}`) ||
      isAbsolute(pathFromRoot)
    ) {
      throw new Error('Stored file path is outside the uploads directory');
    }

    return absolutePath;
  }

  async writeNew(relativePath: string, contents: Uint8Array): Promise<void> {
    const absolutePath = this.resolvePath(relativePath);
    await mkdir(dirname(absolutePath), { recursive: true });
    await writeFile(absolutePath, contents, { flag: 'wx' });
  }

  async read(relativePath: string): Promise<Buffer> {
    return readFile(this.resolvePath(relativePath));
  }

  async move(sourcePath: string, destinationPath: string): Promise<void> {
    const source = this.resolvePath(sourcePath);
    const destination = this.resolvePath(destinationPath);
    await mkdir(dirname(destination), { recursive: true });
    await rename(source, destination);
  }

  async remove(relativePath: string): Promise<void> {
    await rm(this.resolvePath(relativePath), { force: true });
  }

}
