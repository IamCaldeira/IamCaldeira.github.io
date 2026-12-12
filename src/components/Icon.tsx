const paths = {
  arrow: <path d="M4 12h15M14 6l6 6-6 6" />,
  external: (
    <>
      <path d="M13 5h6v6M10 14l9-9" />
      <path d="M19 14v5H5V5h5" />
    </>
  ),
  github: (
    <path d="M9 19c-4.3 1.3-4.3-2.2-6-2.7M15 22v-3.9c.1-1-.3-1.9-.8-2.5 2.7-.3 5.5-1.3 5.5-6a4.7 4.7 0 0 0-1.3-3.3 4.3 4.3 0 0 0-.1-3.3s-1-.3-3.4 1.3a11.6 11.6 0 0 0-6.2 0C6.3 2.7 5.3 3 5.3 3a4.3 4.3 0 0 0-.1 3.3 4.7 4.7 0 0 0-1.3 3.3c0 4.7 2.8 5.7 5.5 6-.5.6-.9 1.5-.8 2.5V22" />
  ),
  pin: (
    <>
      <path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" />
      <circle cx="12" cy="10" r="2.5" />
    </>
  ),
  check: <path d="m5 12 4 4L19 6" />,
  camera: (
    <>
      <path d="M4 8h3l2-2h6l2 2h3v11H4Z" />
      <circle cx="12" cy="13" r="3" />
    </>
  ),
  sync: (
    <>
      <path d="M20 7h-5V2M4 17h5v5" />
      <path d="M19 12a7 7 0 0 0-12-5L5 9M5 12a7 7 0 0 0 12 5l2-2" />
    </>
  ),
  report: (
    <>
      <path d="M6 3h9l4 4v14H6Z" />
      <path d="M14 3v5h5M9 17v-4M12 17v-6M15 17v-2" />
    </>
  ),
  mail: (
    <>
      <rect x="3" y="5" width="18" height="14" />
      <path d="m4 7 8 6 8-6" />
    </>
  ),
  linkedin: (
    <>
      <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-4 0v7h-4v-7a6 6 0 0 1 6-6Z" />
      <rect x="2" y="9" width="4" height="12" />
      <circle cx="4" cy="4" r="2" />
    </>
  ),
  play: <path d="M7 5v14l12-7Z" />,
}

export type IconName = keyof typeof paths

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      {paths[name]}
    </svg>
  )
}

export function Mark() {
  return (
    <svg className="mark" viewBox="0 0 56 56" aria-label="Monograma GC">
      <path d="M42 13H21L11 23v20h21l13-13V23H28v10h7l-5 5H17V25l7-7h18Z" />
      <circle cx="44" cy="12" r="3" />
    </svg>
  )
}
