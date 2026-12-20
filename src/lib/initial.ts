export function initial(name: string): string {
  return (Array.from(name)[0] ?? '').toUpperCase()
}
