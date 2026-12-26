import { expect, test } from 'vitest'
import { canonicalYouTubeUrl, formatClipTime, formatSpan, formatTime, parseTime, youTubeId } from './youtube'

const id = 'dQw4w9WgXcQ'

test.each([
  `https://www.youtube.com/watch?v=${id}`,
  `https://youtube.com/watch?v=${id}`,
  `https://m.youtube.com/watch?v=${id}`,
  `http://www.youtube.com/watch?v=${id}`,
  `https://www.youtube.com/watch?v=${id}&t=42s`,
  `https://www.youtube.com/watch?list=PL123&v=${id}&index=2`,
  `https://youtu.be/${id}`,
  `https://youtu.be/${id}?t=42`,
  `http://youtu.be/${id}`,
  `  https://youtu.be/${id}  `,
  `youtube.com/watch?v=${id}`,
  `HTTPS://WWW.YOUTUBE.COM/watch?v=${id}`,
])('accepts %s', (url) => {
  expect(youTubeId(url)).toBe(id)
})

test.each([
  `https://youtube.com.evil.example/watch?v=${id}`,
  `https://notyoutube.com/watch?v=${id}`,
  `https://youtu.be.evil.example/${id}`,
  `https://notyoutu.be/${id}`,
  `https://evil.example/watch?v=${id}`,
  `https://youtube.com@evil.example/watch?v=${id}`,
  `https://user@www.youtube.com/watch?v=${id}`,
  `https://user:secret@www.youtube.com/watch?v=${id}`,
  `https://user@youtu.be/${id}`,
  `https://www.youtube.com:8080/watch?v=${id}`,
  `https://www.youtube.com/shorts/${id}`,
  `https://www.youtube.com/playlist?list=PL12345678901`,
  `https://www.youtube.com/watch?list=PL12345678901`,
  `https://www.youtube.com/watch?v=${id}x`,
  `https://www.youtube.com/watch?v=${id.slice(0, 10)}`,
  `https://www.youtube.com/watch?v=dQw4w9WgXc!`,
  `https://www.youtube.com/watch?v=`,
  `https://youtu.be/${id}x`,
  `https://youtu.be/${id.slice(0, 10)}`,
  `https://youtu.be/`,
  `https://youtu.be/${id}/extra`,
  `https://www.youtube.com/embed/${id}`,
  `ftp://www.youtube.com/watch?v=${id}`,
  `javascript:alert(1)`,
  `abc`,
  ``,
])('refuses %s', (url) => {
  expect(youTubeId(url)).toBeNull()
})

test('builds the canonical link', () => {
  expect(canonicalYouTubeUrl(id)).toBe(`https://www.youtube.com/watch?v=${id}`)
})

test.each([
  ['1:05', 65],
  ['0:42', 42],
  ['1:02:03', 3723],
  ['65', 65],
  ['0', 0],
  ['  2:00 ', 120],
  ['10:00', 600],
  ['1:05.3', 65.3],
  ['1:05,3', 65.3],
  ['0:00.1', 0.1],
  ['1.5', 1.5],
  ['1:02:03.9', 3723.9],
  ['0:20.0', 20],
  [' 2:00,5 ', 120.5],
])('reads the time %s', (input, seconds) => {
  expect(parseTime(input)).toBe(seconds)
})

test.each([
  '1:75', '1:60', 'abc', '-5', '-1:05', '1:5', '1:02:75', '1:60:00', '', ':30', '1:', '99999999999',
  '1:05.25', '1:05.', '1:05,', '.5', '1:05.3.1', '1:05 .3',
])(
  'refuses the time "%s"',
  (input) => {
    expect(parseTime(input)).toBeNull()
  },
)

test.each([
  [0, '0:00'],
  [5, '0:05'],
  [65, '1:05'],
  [161, '2:41'],
  [3599, '59:59'],
  [3723, '1:02:03'],
])('formats %s seconds as %s', (seconds, text) => {
  expect(formatTime(seconds)).toBe(text)
})

test.each([
  [65, '1:05'],
  [65.3, '1:05.3'],
  [0.1, '0:00.1'],
  [3723.9, '1:02:03.9'],
  [59.95, '1:00'],
  [20.30000000000001, '0:20.3'],
])('formats the clip time %s as %s', (seconds, text) => {
  expect(formatClipTime(seconds)).toBe(text)
})

test.each([
  [8, '8'],
  [4.4, '4.4'],
  [4.40000000001, '4.4'],
  [0.5, '0.5'],
])('formats the length %s seconds as %s', (seconds, text) => {
  expect(formatSpan(seconds)).toBe(text)
})
