import type { IncomingMessage, Server, ServerResponse } from "node:http";
import type { Socket } from "node:dgram";
export interface Options { port?: number; host?: string; artnetStart?: number; origins?: string[]; artnetPort?: number; sacnPort?: number; log?: (text: string) => void; /** beantwortet Anfragen vor dem Vermittler, true heißt erledigt */ page?: (q: IncomingMessage, r: ServerResponse) => boolean; failed?: (e: NodeJS.ErrnoException) => void; /** nur für Tests: anderer mDNS-Anschluss */ mdns?: { port?: number; nets?: string[] } }
export function artDmx(b: Buffer): { u: number; data: Buffer } | null;
export function sacn(b: Buffer): { u: number; data: Buffer; prio: number; end: boolean; source: string } | null;
export class Desk { list: Map<number, { data: Uint8Array; prio: number; source: string; at: number }>; put(u: number, data: ArrayLike<number>, o?: { prio?: number; source?: string; now?: number; end?: boolean }): boolean }
export function frame(data: Uint8Array, op?: number): Buffer;
export function unframe(b: Buffer): { out: { op: number; data: Buffer }[]; rest: Buffer } | null;
export function start(o?: Options): { web: Server; art: Socket; acn: Socket; refused: Set<string>; info(): Info; count(artnetStart: number): void; stop(): void };
interface Heard { error: string; at: number; from: string; universes: number[] }
export interface Info { clients: number; artnet: Heard; sacn: Heard; mvr: { group: string; url: string; stations: number } | null; ndi: { why: string; sources: number; receiving: string[] } | null }
