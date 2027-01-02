export const HEAD: number;
export function places(platform?: string, env?: Record<string, string | undefined>, arch?: string): string[];
export function i420(src: Uint8Array, w: number, h: number, stride: number): Buffer;
export function bgra(src: Buffer, w: number, h: number, stride: number): Buffer;
export interface Window { said(text: string): Promise<void>; close(): void }
export class Ndi { constructor(log?: (t: string) => void, o?: { files?: string[] }); /** leer, „laufzeit“ (nicht installiert), „alt“ (Node ohne node:ffi) oder ein Satz */ why: string; readonly sources: string[]; readonly receiving: string[]; open(to: { text(t: string): void; data(b: Buffer): void }): Window; stop(): void }
