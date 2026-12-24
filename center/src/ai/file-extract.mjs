// 对话附件文本提取：docx / txt / md / json / csv / log。
// 零第三方依赖：docx 自己解 ZIP（stored / deflate）再从 word/document.xml 取文字。
// 只做只读解析，不落地文件；超大文件直接拒绝，避免把上下文撑爆。

import zlib from 'node:zlib';
import { codedError } from '../db/json.mjs';

export const MAX_FILE_BYTES = 8 * 1024 * 1024;
export const MAX_EXTRACT_CHARS = 60000;
export const SUPPORTED_EXT = ['docx', 'txt', 'md', 'markdown', 'json', 'csv', 'log', 'yaml', 'yml'];

const EOCD_SIG = 0x06054b50;
const CEN_SIG = 0x02014b50;
const LOCAL_SIG = 0x04034b50;

function findEocd(buffer) {
  const min = Math.max(0, buffer.length - 65557);
  for (let i = buffer.length - 22; i >= min; i -= 1) {
    if (buffer.readUInt32LE(i) === EOCD_SIG) return i;
  }
  return -1;
}

function readZipEntries(buffer) {
  const eocd = findEocd(buffer);
  if (eocd < 0) throw codedError('FILE_PARSE_FAILED', '不是有效的 docx（找不到 ZIP 结构）', 400);
  const count = buffer.readUInt16LE(eocd + 10);
  let offset = buffer.readUInt32LE(eocd + 16);
  const entries = new Map();
  for (let i = 0; i < count; i += 1) {
    if (offset + 46 > buffer.length || buffer.readUInt32LE(offset) !== CEN_SIG) break;
    const method = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const localOffset = buffer.readUInt32LE(offset + 42);
    const name = buffer.slice(offset + 46, offset + 46 + nameLength).toString('utf8');
    entries.set(name, { method, compressedSize, localOffset });
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

function readZipEntry(buffer, entry) {
  const { localOffset, method, compressedSize } = entry;
  if (buffer.readUInt32LE(localOffset) !== LOCAL_SIG) {
    throw codedError('FILE_PARSE_FAILED', 'docx 内部结构损坏', 400);
  }
  const nameLength = buffer.readUInt16LE(localOffset + 26);
  const extraLength = buffer.readUInt16LE(localOffset + 28);
  const start = localOffset + 30 + nameLength + extraLength;
  const data = buffer.slice(start, start + compressedSize);
  if (method === 0) return data;
  if (method === 8) {
    try {
      return zlib.inflateRawSync(data);
    } catch {
      throw codedError('FILE_PARSE_FAILED', 'docx 内容解压失败', 400);
    }
  }
  throw codedError('FILE_PARSE_UNSUPPORTED', `不支持的 docx 压缩方式：${method}`, 400);
}

/** 把 word/document.xml 转成可读文本：段落换行、单元格用制表符分隔。 */
export function docxXmlToText(xml) {
  const text = String(xml)
    .replace(/<w:tab\s*\/>/g, '\t')
    .replace(/<w:br\s*\/>/g, '\n')
    // 单元格内的段落结束后紧跟单元格边界：先合并成制表符，避免多出一个换行
    .replace(/<\/w:p>\s*<\/w:tc>/g, '\t')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<\/w:tc>/g, '\t')
    .replace(/<\/w:tr>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
  return text
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, '').replace(/\t{2,}/g, '\t').trimEnd())
    .filter((line, index, all) => line !== '' || (all[index - 1] !== '' && index > 0))
    .join('\n')
    .trim();
}

/** 从 docx 缓冲区提取正文。 */
export function extractDocx(buffer) {
  const entries = readZipEntries(buffer);
  const document = entries.get('word/document.xml');
  if (!document) throw codedError('FILE_PARSE_FAILED', 'docx 缺少正文（word/document.xml）', 400);
  return docxXmlToText(readZipEntry(buffer, document).toString('utf8'));
}

function extOf(name) {
  const match = /\.([A-Za-z0-9]+)$/.exec(String(name || ''));
  return match ? match[1].toLowerCase() : '';
}

/**
 * 提取附件文本。
 * @param {{name: string, content_base64?: string, text?: string}} file
 * @returns {{name: string, ext: string, text: string, truncated: boolean, chars: number}}
 */
export function extractFileText(file) {
  const name = String(file?.name || '').trim();
  const ext = extOf(name);
  if (!ext) throw codedError('FILE_NAME_REQUIRED', '附件缺少文件名或扩展名', 400);
  if (!SUPPORTED_EXT.includes(ext)) {
    throw codedError(
      'FILE_TYPE_UNSUPPORTED',
      `暂不支持 ${ext} 文件；支持 ${SUPPORTED_EXT.join(' / ')}`,
      400,
    );
  }

  let buffer = null;
  if (typeof file.text === 'string' && file.text !== '') {
    buffer = Buffer.from(file.text, 'utf8');
  } else if (typeof file.content_base64 === 'string' && file.content_base64 !== '') {
    try {
      buffer = Buffer.from(file.content_base64, 'base64');
    } catch {
      throw codedError('FILE_PARSE_FAILED', `附件 ${name} 内容不是合法 base64`, 400);
    }
  }
  if (!buffer || buffer.length === 0) {
    throw codedError('FILE_EMPTY', `附件 ${name} 没有内容`, 400);
  }
  if (buffer.length > MAX_FILE_BYTES) {
    throw codedError('FILE_TOO_LARGE', `附件 ${name} 超过 ${MAX_FILE_BYTES / 1024 / 1024}MB 上限`, 413);
  }

  let text;
  if (ext === 'docx') {
    text = extractDocx(buffer);
  } else {
    text = buffer.toString('utf8');
  }
  const truncated = text.length > MAX_EXTRACT_CHARS;
  return {
    name,
    ext,
    text: truncated ? text.slice(0, MAX_EXTRACT_CHARS) : text,
    truncated,
    chars: text.length,
  };
}

/** 批量提取；任一失败就整体失败，避免模型面对半截材料。 */
export function extractFiles(files) {
  if (!Array.isArray(files) || files.length === 0) return [];
  if (files.length > 5) throw codedError('FILE_TOO_MANY', '一次最多 5 个附件', 400);
  return files.map((file, index) => {
    try {
      return extractFileText(file);
    } catch (error) {
      throw codedError(error.code || 'FILE_PARSE_FAILED', `第 ${index + 1} 个附件（${file?.name || '未命名'}）：${error.message}`, error.status || 400);
    }
  });
}
