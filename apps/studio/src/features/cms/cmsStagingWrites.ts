import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { savedSource } from '../../shared/dataFileRefusal';

// Only imported by the upstream engine running in an isolated staging directory.
export function writeProjectText(file: string, text: string, expectedSource?: string) {
  if (expectedSource !== undefined && readFileSync(file, 'utf8') !== expectedSource) {
    throw new Error('Content changed before it could be saved');
  }
  writeFileSync(file, savedSource(file, text), 'utf8');
}
export function createProjectText(file: string, text: string) {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, savedSource(file, text), { encoding: 'utf8', flag: 'wx' });
}
