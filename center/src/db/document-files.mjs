// 文档文件的落盘管理：文件存 SAP 服务器的 documents 目录，库里只存相对路径。
//
// 目录规范：
//   <documents 根>/
//     platform/                      平台侧（scope=platform/team/industry）
//       guidance/                    国家与行业规范
//       manual/                      平台手册
//       ...
//     project/<project_id>/          项目侧
//       implementation/              实施方案
//       prototype/                   原型手稿
//       diagram/                     流程图
//       paper/                       论文
//       manual/                      操作手册
//       demo_video/                  录屏
//       <document_id>/               同一文档的多个版本
//         v1-<file name>
//         v2-<file name>
//
// 安全：所有路径都相对于 documents 根解析，并且校验结果仍在根内（防 .. 逃逸）。
//
// 为什么用 base64 上传：Center 的 HTTP 层只解析 JSON body，引入 multipart 解析
// 要多一个依赖（项目约定默认不引入第三方依赖）。文档通常几 MB，base64 的体积
// 开销可以接受；将来若要传大文件，再加 raw body 通道即可。

import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { codedError } from './json.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
/** 仓库根：center/src/db → center/src → center → 仓库根。 */
const REPO_ROOT = path.dirname(path.dirname(path.dirname(HERE)));

/** 默认根目录：优先 SAP_DATA_ROOT（容器内是 /sap），否则仓库下的 data/documents。 */
export function documentsRoot(env = process.env) {
  const explicit = String(env.SAP_DOCUMENTS_ROOT ?? '').trim();
  if (explicit) return path.resolve(explicit);
  const dataRoot = String(env.SAP_DATA_ROOT ?? '').trim();
  if (dataRoot) return path.resolve(dataRoot, 'documents');
  return path.resolve(REPO_ROOT, 'data', 'documents');
}

/** 把相对路径解析成绝对路径，并确保没有逃出根目录。 */
export function resolveDocumentFile(relPath, env = process.env) {
  const root = documentsRoot(env);
  const value = String(relPath ?? '').trim().replace(/\\/g, '/');
  if (!value) throw codedError('DOCUMENT_PATH_INVALID', '文档路径为空', 400);
  if (value.startsWith('/') || /^[a-z]:/i.test(value)) {
    throw codedError('DOCUMENT_PATH_INVALID', '文档路径必须是相对路径', 400);
  }
  const absolute = path.resolve(root, value);
  const normalizedRoot = `${root}${path.sep}`;
  if (absolute !== root && !absolute.startsWith(normalizedRoot)) {
    throw codedError('DOCUMENT_PATH_INVALID', '文档路径越界', 400);
  }
  return absolute;
}

/** 生成相对路径（不含文件名前缀的版本号）。 */
export function buildDocumentRelativePath({ scope, projectId, documentId, version, fileName }) {
  const safeName = sanitizeFileName(fileName);
  const versioned = `v${Number(version) || 1}-${safeName}`;
  if (scope === 'project') {
    if (!projectId) throw codedError('DOCUMENT_PROJECT_REQUIRED', '项目侧文档需要 project_id', 400);
    return `project/${sanitizeSegment(projectId)}/${sanitizeSegment(documentId)}/${versioned}`;
  }
  return `${sanitizeSegment(scope)}/${sanitizeSegment(documentId)}/${versioned}`;
}

/** 文件名只保留安全字符，去掉路径分隔符与控制字符。 */
export function sanitizeFileName(name) {
  const base = path.basename(String(name ?? '').replace(/\\/g, '/'));
  const cleaned = base.replace(/[\u0000-\u001f<>:"|?*]/g, '_').trim();
  if (!cleaned || cleaned === '.' || cleaned === '..') {
    throw codedError('DOCUMENT_FILE_NAME_INVALID', '文件名不合法', 400);
  }
  return cleaned.slice(0, 200);
}

/** 路径段只保留字母数字与少量符号。 */
function sanitizeSegment(value) {
  const text = String(value ?? '').replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
  if (!text) throw codedError('DOCUMENT_PATH_INVALID', '路径段不合法', 400);
  return text.slice(0, 80);
}

/** 常见扩展名 → MIME。 */
const MIME_BY_EXT = {
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.md': 'text/markdown',
  '.txt': 'text/plain',
  '.csv': 'text/csv',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.dwg': 'application/acad',
  '.dxf': 'application/dxf',
  '.tif': 'image/tiff',
  '.tiff': 'image/tiff',
  '.zip': 'application/zip',
};

export function mimeFromName(fileName) {
  const ext = path.extname(String(fileName ?? '')).toLowerCase();
  return MIME_BY_EXT[ext] ?? 'application/octet-stream';
}

/** 计算 sha256（十六进制）。 */
export function sha256(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

/**
 * 保存文档文件到磁盘。
 * @param {object} input
 * @param {string} input.scope
 * @param {string} [input.project_id]
 * @param {string} input.document_id
 * @param {number} [input.version]
 * @param {string} input.file_name
 * @param {Buffer} input.buffer
 * @returns {Promise<{file_path: string, file_name: string, file_size: number, mime: string, digest: string, absolute_path: string}>}
 */
export async function saveDocumentFile(input) {
  const buffer = Buffer.isBuffer(input.buffer) ? input.buffer : Buffer.from(input.buffer ?? '');
  if (buffer.length === 0) throw codedError('DOCUMENT_FILE_EMPTY', '文件内容为空', 400);

  const relPath = buildDocumentRelativePath({
    scope: input.scope,
    projectId: input.project_id,
    documentId: input.document_id,
    version: input.version,
    fileName: input.file_name,
  });
  const absolute = resolveDocumentFile(relPath);
  await fs.mkdir(path.dirname(absolute), { recursive: true });
  await fs.writeFile(absolute, buffer);

  return {
    file_path: relPath,
    file_name: path.basename(relPath).replace(/^v\d+-/, ''),
    file_size: buffer.length,
    mime: mimeFromName(input.file_name),
    digest: sha256(buffer),
    absolute_path: absolute,
  };
}

/** 读取文档文件。 */
export async function readDocumentFile(relPath) {
  const absolute = resolveDocumentFile(relPath);
  try {
    const buffer = await fs.readFile(absolute);
    return { buffer, absolute_path: absolute };
  } catch (error) {
    if (error?.code === 'ENOENT') {
      throw codedError('DOCUMENT_FILE_MISSING', `文档文件不存在：${relPath}`, 404);
    }
    throw error;
  }
}

/** 删除文档文件；不存在不报错。 */
export async function removeDocumentFile(relPath) {
  if (!relPath) return false;
  const absolute = resolveDocumentFile(relPath);
  try {
    await fs.unlink(absolute);
    return true;
  } catch (error) {
    if (error?.code === 'ENOENT') return false;
    throw error;
  }
}

/** 判断文件是否存在。 */
export async function documentFileExists(relPath) {
  if (!relPath) return false;
  try {
    await fs.access(resolveDocumentFile(relPath));
    return true;
  } catch {
    return false;
  }
}