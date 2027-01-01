import type { Server } from "node:http";
import type { Socket } from "node:dgram";
export interface Options { port?: number; host?: string; artnetStart?: number; origins?: string[]; artnetPort?: number; sacnPort?: number; log?: (text: string) => void }
export function artDmx(b: Buffer): { u: number; data: Buffer } | null;
export function sacn(b: Buffer): { u: number; data: Buffer; prio: number; end: boolean; source: string } | null;
export class Desk { list: Map<number, { data: Uint8Array; prio: number; source: string; at: number }>; put(u: number, data: ArrayLike<number>, o?: { prio?: number; source?: string; now?: number; end?: boolean }): boolean }
export function start(o?: Options): { web: Server; art: Socket; acn: Socket; stop(): void };
