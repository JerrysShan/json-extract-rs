import type { Buffer } from 'node:buffer'

export function getRaw(input: Buffer, path: readonly (string | number)[]): string
export function get(input: Buffer, path: readonly (string | number)[]): unknown
