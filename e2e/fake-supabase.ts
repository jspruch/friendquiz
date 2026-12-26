import { randomUUID } from 'node:crypto'
import type { BrowserContext, Route, WebSocketRoute } from '@playwright/test'
import { FAKE_YOUTUBE_SCRIPT } from './fake-youtube.ts'

type Row = Record<string, any>
type Reply = { status: number; body?: unknown; raw?: Buffer; type?: string }

export const HOST_ID = '11111111-1111-4111-8111-111111111111'
export const HOST_EMAIL = 'host@example.com'
export const HOST_GOOGLE_NAME = 'Jan Kowalski'

const BLANK = /^[ \t\n\r\u00a0\u3000\u200b\ufeff]*$/
const TRIM = /^[ \t\n\r\u00a0\u3000\u200b\ufeff]+|[ \t\n\r\u00a0\u3000\u200b\ufeff]+$/g
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
const IMAGE_PATH = new RegExp(`^${UUID}/${UUID}/${UUID}\\.(jpg|jpeg|png|gif|webp)$`)
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp']
const THUMBNAIL = Buffer.from('R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==', 'base64')
const RESERVED = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'])
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

const QUESTION_COLUMNS = [
  'position', 'text', 'answer', 'answer_number', 'media_type', 'image_path', 'image_name',
  'youtube_url', 'yt_start', 'yt_end', 'yt_sound', 'yt_autoplay', 'yt_hide_title',
  'question_type', 'option_a', 'option_b', 'option_c', 'correct_option',
]
const SESSION_COLUMNS = ['current_slide', 'screen', 'clip', 'blackout', 'status', 'finished_at']

const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')

function tokenFor(userId: string): string {
  const now = Math.floor(Date.now() / 1000)
  const claims = { sub: userId, role: 'authenticated', aud: 'authenticated', iat: now, exp: now + 36000 }
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(claims)}.ZmFrZQ`
}

function subjectOf(authorization: string | undefined): string | null {
  const token = authorization?.replace(/^Bearer /, '').split('.')[1]
  if (!token) return null
  try {
    const sub = JSON.parse(Buffer.from(token, 'base64url').toString()).sub
    return typeof sub === 'string' ? sub : null
  } catch {
    return null
  }
}

function userObject() {
  return {
    id: HOST_ID,
    aud: 'authenticated',
    role: 'authenticated',
    email: HOST_EMAIL,
    app_metadata: { provider: 'google', providers: ['google'] },
    user_metadata: { full_name: HOST_GOOGLE_NAME },
    created_at: '2026-01-01T00:00:00Z',
  }
}

function sessionObject() {
  const now = Math.floor(Date.now() / 1000)
  return {
    access_token: tokenFor(HOST_ID),
    refresh_token: 'e2e-refresh-token',
    token_type: 'bearer',
    expires_in: 36000,
    expires_at: now + 36000,
    user: userObject(),
  }
}

export function storedSession(origin: string): { key: string; value: string } {
  return {
    key: `sb-${new URL(origin).hostname.split('.')[0]}-auth-token`,
    value: JSON.stringify(sessionObject()),
  }
}

const filled = (value: unknown) => typeof value === 'string' && !BLANK.test(value)
const chars = (value: string) => [...value].length

function isComplete(question: Row): boolean {
  if (!filled(question.text) && question.media_type !== 'image' && question.media_type !== 'youtube') return false
  const answered =
    question.category_id === null
      ? question.answer_number !== null
      : question.question_type === 'choice'
        ? [question.option_a, question.option_b, question.option_c].every((option) => filled(option ?? '')) &&
          question.correct_option !== null
        : filled(question.answer)
  if (!answered) return false
  if (question.media_type === 'image') return filled(question.image_path ?? '')
  if (question.media_type === 'youtube') return filled(question.youtube_url ?? '')
  return true
}

function fail(status: number, code: string, message: string): Reply {
  return { status, body: { code, message, details: null, hint: null } }
}

function splitTop(select: string): string[] {
  const parts: string[] = []
  let depth = 0
  let current = ''
  for (const char of select) {
    if (char === '(') depth++
    if (char === ')') depth--
    if (char === ',' && depth === 0) {
      parts.push(current.trim())
      current = ''
    } else current += char
  }
  if (current.trim()) parts.push(current.trim())
  return parts
}

function pick(row: Row, columns: string[]): Row {
  const out: Row = {}
  for (const column of columns) out[column] = row[column]
  return out
}

function parseMultipartFile(body: Buffer, contentType: string): { data: Buffer; type: string } | null {
  const boundary = /boundary=(?:"([^"]+)"|([^;]+))/.exec(contentType)
  if (!boundary) return null
  const marker = Buffer.from(`--${boundary[1] ?? boundary[2]}`)
  let at = body.indexOf(marker)
  while (at !== -1) {
    const next = body.indexOf(marker, at + marker.length)
    if (next === -1) break
    const part = body.subarray(at + marker.length, next)
    const split = part.indexOf('\r\n\r\n')
    if (split !== -1) {
      const head = part.subarray(0, split).toString()
      if (/filename=/.test(head)) {
        const type = /content-type:\s*([^\r\n]+)/i.exec(head)?.[1] ?? 'application/octet-stream'
        return { data: part.subarray(split + 4, part.length - 2), type }
      }
    }
    at = next
  }
  return null
}

class UnsupportedFilter extends Error {}

type Client = {
  ws: WebSocketRoute
  topics: Set<string>
  privateTopics: Set<string>
  tracked: Map<string, Row>
  keys: Map<string, string>
  ref: string
}

export type FakeSupabase = ReturnType<typeof createFake>

export function createFake(origin: string) {
  const db = {
    profiles: [] as Row[],
    quizzes: [] as Row[],
    categories: [] as Row[],
    questions: [] as Row[],
    sessions: [] as Row[],
    teams: [] as Row[],
    scores: [] as Row[],
    guesses: [] as Row[],
  }
  const objects = new Map<string, { data: Buffer; type: string }>()
  const screens: Row[] = []
  const clients = new Set<Client>()
  const blocked: string[] = []
  const realtime = { joined: new Set<string>(), screenMessages: 0 }
  let clock = Date.now()
  let connections = 0

  const stamp = () => new Date((clock += 1)).toISOString()

  function overview(quiz: Row): Row {
    const questions = db.questions.filter((question) => question.quiz_id === quiz.id)
    const done = questions.filter((question) => question.is_complete).length
    const named = db.categories.filter((category) => category.quiz_id === quiz.id && filled(category.name)).length
    return {
      id: quiz.id,
      owner_id: quiz.owner_id,
      name: quiz.name,
      created_at: quiz.created_at,
      updated_at: quiz.updated_at,
      completed_questions: done,
      is_finished: done === 46 && named === 9,
    }
  }

  const touch = (quizId: string) => {
    const quiz = db.quizzes.find((row) => row.id === quizId)
    if (quiz) quiz.updated_at = stamp()
  }

  const quizOwned = (quizId: string, who: string) =>
    db.quizzes.some((quiz) => quiz.id === quizId && quiz.owner_id === who)
  const sessionOwned = (sessionId: string, who: string) =>
    db.sessions.some((session) => session.id === sessionId && session.owner_id === who)
  const teamOwned = (teamId: string, who: string) => {
    const team = db.teams.find((row) => row.id === teamId)
    return !!team && sessionOwned(team.session_id, who)
  }

  function scope(table: string, who: string): Row[] | null {
    switch (table) {
      case 'profiles':
        return db.profiles.filter((row) => row.id === who)
      case 'quizzes':
        return db.quizzes.filter((row) => row.owner_id === who)
      case 'quiz_overview':
        return db.quizzes.filter((row) => row.owner_id === who).map(overview)
      case 'categories':
        return db.categories.filter((row) => quizOwned(row.quiz_id, who))
      case 'questions':
        return db.questions.filter((row) => quizOwned(row.quiz_id, who))
      case 'game_sessions':
        return db.sessions.filter((row) => row.owner_id === who)
      case 'teams':
        return db.teams.filter((row) => sessionOwned(row.session_id, who))
      case 'scores':
        return db.scores.filter((row) => teamOwned(row.team_id, who))
      case 'tiebreak_guesses':
        return db.guesses.filter((row) => teamOwned(row.team_id, who))
      default:
        return null
    }
  }

  function passes(row: Row, url: URL): boolean {
    for (const [key, raw] of url.searchParams) {
      if (RESERVED.has(key)) continue
      const dot = raw.indexOf('.')
      const operator = raw.slice(0, dot)
      const value = raw.slice(dot + 1)
      const actual =
        key === 'teams.session_id' ? db.teams.find((team) => team.id === row.team_id)?.session_id : row[key]
      if (operator === 'eq') {
        if (String(actual) !== value) return false
      } else if (operator === 'is' && value === 'null') {
        if (actual !== null && actual !== undefined) return false
      } else {
        throw new UnsupportedFilter(`The fake does not implement the filter ${key}=${raw}`)
      }
    }
    return true
  }

  function order(rows: Row[], url: URL): Row[] {
    const spec = url.searchParams.get('order')
    let out = [...rows]
    if (spec) {
      const [column, direction] = spec.split('.')
      out.sort((a, b) => (a[column] > b[column] ? 1 : a[column] < b[column] ? -1 : 0) * (direction === 'desc' ? -1 : 1))
    }
    const limit = url.searchParams.get('limit')
    if (limit) out = out.slice(0, Number(limit))
    return out
  }

  function shape(row: Row, select: string | null): Row {
    if (!select) return row
    const out: Row = {}
    for (const part of splitTop(select)) {
      const embed = /^(\w+)(!inner)?\((.*)\)$/.exec(part)
      if (embed) {
        if (embed[1] === 'teams' && !embed[2]) {
          const columns = embed[3].split(',').map((column) => column.trim())
          out.teams = db.teams
            .filter((team) => team.session_id === row.id)
            .sort((a, b) => a.position - b.position)
            .map((team) => pick(team, columns))
        }
      } else if (part === '*') Object.assign(out, row)
      else out[part] = row[part]
    }
    return out
  }

  function respond(rows: Row[], headers: Record<string, string>, select: string | null, status = 200): Reply {
    const shaped = rows.map((row) => shape(row, select))
    if (headers.accept?.includes('vnd.pgrst.object')) {
      if (shaped.length !== 1) {
        return fail(406, 'PGRST116', 'JSON object requested, multiple (or no) rows returned')
      }
      return { status, body: shaped[0] }
    }
    return { status, body: shaped }
  }

  const wantsRows = (headers: Record<string, string>) => !!headers.prefer?.includes('return=representation')

  function checkQuestion(question: Row): Reply | null {
    if (chars(question.text) > 500) return fail(400, '23514', 'new row violates check constraint "questions_text_length"')
    if (chars(question.answer) > 200) return fail(400, '23514', 'new row violates check constraint "questions_answer_length"')
    if (question.youtube_url && chars(question.youtube_url) > 200) {
      return fail(400, '23514', 'new row violates check constraint "questions_youtube_url_length"')
    }
    if (question.image_name && chars(question.image_name) > 200) {
      return fail(400, '23514', 'new row violates check constraint "questions_image_name_check"')
    }
    if (!['none', 'image', 'youtube'].includes(question.media_type)) {
      return fail(400, '23514', 'new row violates check constraint "questions_media_type_check"')
    }
    if (question.yt_start !== null && question.yt_start < 0) {
      return fail(400, '23514', 'new row violates check constraint "questions_yt_start_check"')
    }
    if (question.yt_end !== null && question.yt_start !== null && question.yt_end <= question.yt_start) {
      return fail(400, '23514', 'new row violates check constraint "questions_check"')
    }
    if (question.image_path !== null && !IMAGE_PATH.test(question.image_path)) {
      return fail(400, '23514', 'new row violates check constraint "questions_image_path_format"')
    }
    if (question.answer_number !== null && !Number.isFinite(Number(question.answer_number))) {
      return fail(400, '23514', 'new row violates check constraint "questions_answer_number_check"')
    }
    if (!['open', 'choice'].includes(question.question_type)) {
      return fail(400, '23514', 'new row violates check constraint "questions_question_type_check"')
    }
    if (question.category_id === null && question.question_type !== 'open') {
      return fail(400, '23514', 'new row violates check constraint "questions_choice_in_category"')
    }
    for (const key of ['option_a', 'option_b', 'option_c']) {
      if (chars(question[key]) > 200) return fail(400, '23514', `new row violates check constraint "questions_${key}_check"`)
    }
    if (question.correct_option !== null && !['a', 'b', 'c'].includes(question.correct_option)) {
      return fail(400, '23514', 'new row violates check constraint "questions_correct_option_check"')
    }
    return null
  }

  function patchTable(table: string, who: string, url: URL, headers: Record<string, string>, body: Row): Reply {
    const rows = (scope(table, who) ?? []).filter((row) => passes(row, url))
    const select = url.searchParams.get('select')
    const allowed: Record<string, string[]> = {
      quizzes: ['name'],
      categories: ['name'],
      teams: ['name'],
      questions: QUESTION_COLUMNS,
      game_sessions: SESSION_COLUMNS,
      profiles: ['display_name'],
    }
    const columns = allowed[table]
    if (!columns) return fail(404, 'PGRST205', `no table ${table}`)
    for (const key of Object.keys(body)) {
      if (!columns.includes(key)) return fail(403, '42501', `permission denied for table ${table}`)
    }
    for (const row of rows) {
      const next = { ...row, ...body }
      if (table === 'quizzes' && (!filled(next.name) || chars(next.name) > 100)) {
        return fail(400, '23514', 'new row violates check constraint "quizzes_name_check"')
      }
      if (table === 'categories' && chars(next.name) > 100) {
        return fail(400, '23514', 'new row violates check constraint "categories_name_check"')
      }
      if (table === 'teams' && (chars(next.name) < 1 || chars(next.name) > 60 || !filled(next.name))) {
        return fail(400, '23514', 'new row violates check constraint "teams_name_check"')
      }
      if (table === 'questions') {
        const refused = checkQuestion(next)
        if (refused) return refused
      }
      if (table === 'game_sessions') {
        const refused = sessionUpdate(row, next)
        if (refused) return refused
        continue
      }
      Object.assign(row, body)
      if (table === 'questions') {
        row.is_complete = isComplete(row)
        touch(row.quiz_id)
      }
      if (table === 'categories') touch(row.quiz_id)
    }
    if (table === 'quizzes') for (const row of rows) row.updated_at = stamp()
    if (!wantsRows(headers)) return { status: 204 }
    return respond(rows, headers, select)
  }

  function sessionUpdate(row: Row, next: Row): Reply | null {
    if (typeof next.current_slide !== 'string' || next.current_slide.length < 1 || next.current_slide.length > 40) {
      return fail(400, '23514', 'new row violates check constraint "game_sessions_current_slide_check"')
    }
    if (!['live', 'finished'].includes(next.status)) {
      return fail(400, '23514', 'new row violates check constraint "game_sessions_status_check"')
    }
    if (typeof next.screen !== 'object' || next.screen === null || Array.isArray(next.screen)) {
      return fail(400, '23514', 'new row violates check constraint "game_sessions_screen_check"')
    }
    if (typeof next.clip !== 'object' || next.clip === null || JSON.stringify(next.clip).length > 1000) {
      return fail(400, '23514', 'new row violates check constraint "game_sessions_clip_check"')
    }
    const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
    if (row.status === 'finished' && next.status !== 'finished') {
      return fail(400, '55000', 'A finished game cannot be reopened')
    }
    if (
      row.status === 'finished' &&
      (!same(next.screen, row.screen) ||
        !same(next.clip, row.clip) ||
        next.blackout !== row.blackout ||
        next.current_slide !== row.current_slide)
    ) {
      return fail(400, '55000', 'A finished game cannot be changed')
    }
    next.finished_at = next.status === 'finished' ? (row.finished_at ?? new Date().toISOString()) : null
    const moved =
      !same(next.screen, row.screen) ||
      !same(next.clip, row.clip) ||
      next.blackout !== row.blackout ||
      next.status !== row.status
    next.revision = moved ? row.revision + 1 : row.revision
    Object.assign(row, next)
    if (moved) {
      screens.push({ revision: row.revision, slide: row.current_slide, screen: row.screen })
      broadcastScreen(row)
    }
    return null
  }

  function upsert(table: string, who: string, url: URL, headers: Record<string, string>, body: Row | Row[]): Reply {
    const list = Array.isArray(body) ? body : [body]
    const saved: Row[] = []
    for (const incoming of list) {
      if (table === 'profiles') {
        if (incoming.id !== who) return fail(403, '42501', 'new row violates row-level security policy for table "profiles"')
        if (!filled(incoming.display_name) || chars(incoming.display_name.trim()) > 50) {
          return fail(400, '23514', 'new row violates check constraint "profiles_display_name_check"')
        }
        const existing = db.profiles.find((row) => row.id === incoming.id)
        if (existing) Object.assign(existing, { display_name: incoming.display_name })
        else db.profiles.push({ id: incoming.id, display_name: incoming.display_name, created_at: stamp() })
        saved.push(db.profiles.find((row) => row.id === incoming.id)!)
      } else if (table === 'scores' || table === 'tiebreak_guesses') {
        if (!teamOwned(incoming.team_id, who)) {
          return fail(403, '42501', `new row violates row-level security policy for table "${table}"`)
        }
        const target = table === 'scores' ? db.scores : db.guesses
        const key = table === 'scores' ? 'category_position' : 'question_id'
        if (table === 'scores') {
          if (!Number.isInteger(incoming.points) || incoming.points < 0 || incoming.points > 5) {
            return fail(400, '23514', 'new row violates check constraint "scores_points_check"')
          }
          if (!Number.isInteger(incoming.category_position) || incoming.category_position < 1 || incoming.category_position > 9) {
            return fail(400, '23514', 'new row violates check constraint "scores_category_position_check"')
          }
        } else {
          const team = db.teams.find((row) => row.id === incoming.team_id)!
          const session = db.sessions.find((row) => row.id === team.session_id)!
          const question = db.questions.find((row) => row.id === incoming.question_id)
          if (!question || question.quiz_id !== session.quiz_id || question.category_id !== null) {
            return fail(403, '42501', 'new row violates row-level security policy for table "tiebreak_guesses"')
          }
          if (!Number.isFinite(Number(incoming.guess))) {
            return fail(400, '23514', 'new row violates check constraint "tiebreak_guesses_guess_check"')
          }
        }
        const at = target.findIndex((row) => row.team_id === incoming.team_id && row[key] === incoming[key])
        if (at >= 0) target[at] = { ...target[at], ...incoming }
        else target.push({ ...incoming })
        saved.push(at >= 0 ? target[at] : target[target.length - 1])
      } else return fail(404, 'PGRST205', `no table ${table}`)
    }
    if (!wantsRows(headers)) return { status: 201 }
    return respond(saved, headers, url.searchParams.get('select'), 201)
  }

  function deleteRows(table: string, who: string, url: URL): Reply {
    const rows = (scope(table, who) ?? []).filter((row) => passes(row, url))
    if (table === 'quizzes') {
      for (const quiz of rows) {
        const sessions = db.sessions.filter((session) => session.quiz_id === quiz.id).map((session) => session.id)
        const teams = db.teams.filter((team) => sessions.includes(team.session_id)).map((team) => team.id)
        db.scores = db.scores.filter((row) => !teams.includes(row.team_id))
        db.guesses = db.guesses.filter((row) => !teams.includes(row.team_id))
        db.teams = db.teams.filter((team) => !teams.includes(team.id))
        db.sessions = db.sessions.filter((session) => !sessions.includes(session.id))
        db.questions = db.questions.filter((question) => question.quiz_id !== quiz.id)
        db.categories = db.categories.filter((category) => category.quiz_id !== quiz.id)
        db.quizzes = db.quizzes.filter((row) => row.id !== quiz.id)
      }
    } else if (table === 'scores') db.scores = db.scores.filter((row) => !rows.includes(row))
    else if (table === 'tiebreak_guesses') db.guesses = db.guesses.filter((row) => !rows.includes(row))
    else return fail(403, '42501', `permission denied for table ${table}`)
    return { status: 204 }
  }

  function createQuiz(who: string | null, args: Row): Reply {
    if (!who) return fail(400, '28000', 'Not signed in')
    const name = String(args.quiz_name ?? '').replace(TRIM, '')
    if (!name || chars(name) > 100) return fail(400, '23514', 'new row violates check constraint "quizzes_name_check"')
    const quiz = { id: randomUUID(), owner_id: who, name, created_at: stamp(), updated_at: stamp() }
    db.quizzes.push(quiz)
    const blank = {
      text: '', answer: '', answer_number: null, media_type: 'none', image_path: null, image_name: null,
      youtube_url: null, yt_start: null, yt_end: null, yt_sound: true, yt_autoplay: false, yt_hide_title: true,
      question_type: 'open', option_a: '', option_b: '', option_c: '', correct_option: null,
      is_complete: false,
    }
    for (let position = 1; position <= 9; position++) {
      const category = { id: randomUUID(), quiz_id: quiz.id, position, name: '' }
      db.categories.push(category)
      for (let n = 1; n <= 5; n++) {
        db.questions.push({ ...blank, id: randomUUID(), quiz_id: quiz.id, category_id: category.id, position: n })
      }
    }
    db.questions.push({ ...blank, id: randomUUID(), quiz_id: quiz.id, category_id: null, position: 1 })
    return { status: 200, body: quiz.id }
  }

  function swapQuestions(who: string | null, args: Row): Reply {
    if (!who) return fail(401, '42501', 'permission denied')
    const a = db.questions.find((row) => row.id === args.a && quizOwned(row.quiz_id, who))
    const b = db.questions.find((row) => row.id === args.b && quizOwned(row.quiz_id, who))
    if (a && b && a.quiz_id === b.quiz_id && a.category_id === b.category_id) {
      const position = a.position
      a.position = b.position
      b.position = position
      touch(a.quiz_id)
    }
    return { status: 204 }
  }

  function createGame(who: string | null, args: Row): Reply {
    if (!who) return fail(400, '28000', 'Not signed in')
    const quiz = db.quizzes.find((row) => row.id === args.quiz && row.owner_id === who)
    if (!quiz) return fail(403, '42501', 'Quiz not found')
    if (!overview(quiz).is_finished) return fail(400, '55000', 'The quiz is not finished')
    const names = args.team_names
    if (!Array.isArray(names) || names.length < 1 || names.length > 100) {
      return fail(400, '22023', 'A game needs 1 to 100 teams')
    }
    const cleaned = names.map((name) => (typeof name === 'string' ? name.replace(TRIM, '') : ''))
    if (cleaned.some((name) => !name || chars(name) > 60)) {
      return fail(400, '22023', 'Team names must have 1 to 60 characters')
    }
    if (db.sessions.some((session) => session.quiz_id === quiz.id && session.status === 'live')) {
      return fail(409, '23505', 'duplicate key value violates unique constraint "game_sessions_one_live_per_quiz_idx"')
    }
    const ids = cleaned.map(() => randomUUID())
    let code = ''
    do {
      code = Array.from({ length: 6 }, () => CODE_ALPHABET[Math.floor(Math.random() * 32)]).join('')
    } while (db.sessions.some((session) => session.code === code))
    const teamsOnScreen = args.teams_on_screen === true
    const screen = {
      kind: 'lobby',
      quizName: quiz.name,
      teams: teamsOnScreen ? cleaned.map((name, index) => ({ id: ids[index], name, color: index % 6 })) : null,
    }
    const session = {
      id: randomUUID(),
      quiz_id: quiz.id,
      owner_id: who,
      code,
      current_slide: 'lobby',
      screen,
      clip: { playing: false, restarts: 0, volume: 80 },
      blackout: false,
      show_teams: teamsOnScreen,
      revision: 1,
      status: 'live',
      created_at: stamp(),
      finished_at: null,
    }
    db.sessions.push(session)
    screens.push({ revision: 1, slide: 'lobby', screen })
    cleaned.forEach((name, index) => {
      db.teams.push({ id: ids[index], session_id: session.id, name, position: index + 1 })
    })
    return { status: 200, body: session.id }
  }

  function getScreen(args: Row): Reply {
    const session = db.sessions.find((row) => row.code === String(args.game_code).toUpperCase())
    if (!session) return { status: 200, body: [] }
    return {
      status: 200,
      body: [{
        payload: session.screen,
        blackout: session.blackout,
        clip: session.clip,
        revision: session.revision,
        status: session.status,
      }],
    }
  }

  function rest(method: string, url: URL, body: Buffer | null, headers: Record<string, string>, who: string | null): Reply {
    const name = url.pathname.replace('/rest/v1/', '')
    const args: Row = body && body.length ? JSON.parse(body.toString()) : {}
    if (name.startsWith('rpc/')) {
      switch (name.slice(4)) {
        case 'create_quiz':
          return createQuiz(who, args)
        case 'swap_questions':
          return swapQuestions(who, args)
        case 'create_game':
          return createGame(who, args)
        case 'get_screen':
          return getScreen(args)
        default:
          return fail(404, 'PGRST202', `no function ${name}`)
      }
    }
    if (!who) return fail(401, '42501', `permission denied for table ${name}`)
    const rows = scope(name, who)
    if (!rows) return fail(404, 'PGRST205', `no table ${name}`)
    const select = url.searchParams.get('select')
    if (method === 'GET') {
      return respond(order(rows.filter((row) => passes(row, url)), url), headers, select)
    }
    if (method === 'PATCH') return patchTable(name, who, url, headers, args)
    if (method === 'POST') return upsert(name, who, url, headers, args)
    if (method === 'DELETE') return deleteRows(name, who, url)
    return fail(405, 'PGRST000', 'method not supported')
  }

  function storage(method: string, url: URL, body: Buffer | null, headers: Record<string, string>, who: string | null): Reply {
    const prefix = '/storage/v1/object/'
    const path = decodeURIComponent(url.pathname.slice(prefix.length))
    const notFound = { status: 404, body: { statusCode: '404', error: 'not_found', message: 'Object not found' } }
    if (path.startsWith('sign/quiz-media/')) {
      const object = path.slice('sign/quiz-media/'.length)
      if (method === 'GET') {
        const file = objects.get(object)
        return file ? { status: 200, raw: file.data, type: file.type } : notFound
      }
      if (!who || !objects.has(object)) return notFound
      return { status: 200, body: { signedURL: `/object/sign/quiz-media/${object}?token=e2e` } }
    }
    if (path.startsWith('list/quiz-media')) return { status: 200, body: [] }
    if (!path.startsWith('quiz-media')) return notFound
    if (method === 'DELETE' && path === 'quiz-media') {
      const removed: Row[] = []
      for (const object of JSON.parse(body?.toString() ?? '{}').prefixes ?? []) {
        if (objects.delete(object)) removed.push({ name: object })
      }
      return { status: 200, body: removed }
    }
    const object = path.slice('quiz-media/'.length)
    const refused = { status: 403, body: { statusCode: '403', error: 'Unauthorized', message: 'new row violates row-level security policy' } }
    const [owner, quizId, file] = object.split('/')
    const questionId = file?.split('.')[0]
    if (!who || owner !== who || !IMAGE_PATH.test(object) || !quizOwned(quizId, who)) return refused
    if (!db.questions.some((question) => question.id === questionId && question.quiz_id === quizId)) return refused
    const parsed = parseMultipartFile(body ?? Buffer.alloc(0), headers['content-type'] ?? '')
    if (!parsed || !IMAGE_TYPES.includes(parsed.type)) {
      return { status: 415, body: { statusCode: '415', error: 'invalid_mime_type', message: 'mime type not supported' } }
    }
    if (objects.has(object) && headers['x-upsert'] !== 'true') {
      return { status: 400, body: { statusCode: '409', error: 'Duplicate', message: 'The resource already exists' } }
    }
    objects.set(object, parsed)
    return { status: 200, body: { Id: randomUUID(), Key: `quiz-media/${object}` } }
  }

  async function handleHttp(route: Route) {
    const request = route.request()
    const url = new URL(request.url())
    const headers = request.headers()
    const who = subjectOf(headers.authorization)
    let reply: Reply
    if (request.method() === 'OPTIONS') reply = { status: 204 }
    else if (url.pathname.startsWith('/rest/v1/')) {
      try {
        reply = rest(request.method(), url, request.postDataBuffer(), headers, who)
      } catch (failure) {
        if (!(failure instanceof UnsupportedFilter)) throw failure
        reply = fail(400, 'PGRST100', failure.message)
      }
    } else if (url.pathname.startsWith('/storage/v1/')) reply = storage(request.method(), url, request.postDataBuffer(), headers, who)
    else if (url.pathname === '/auth/v1/user') {
      reply = who ? { status: 200, body: userObject() } : { status: 401, body: { message: 'not signed in' } }
    } else if (url.pathname === '/auth/v1/token') reply = { status: 200, body: sessionObject() }
    else if (url.pathname === '/auth/v1/logout') reply = { status: 204 }
    else reply = { status: 404, body: { message: `no ${request.method()} ${url.pathname}` } }
    if (reply.raw) {
      await route.fulfill({ status: reply.status, body: reply.raw, contentType: reply.type })
      return
    }
    await route.fulfill({
      status: reply.status,
      contentType: 'application/json',
      body: reply.body === undefined ? undefined : JSON.stringify(reply.body),
    })
  }

  const members = (topic: string) => [...clients].filter((client) => client.topics.has(topic))
  const wire = (topic: string) => (topic === 'phoenix' ? topic : `realtime:${topic}`)

  function push(client: Client, joinRef: string | null, ref: string | null, topic: string, event: string, payload: unknown) {
    client.ws.send(JSON.stringify([joinRef, ref, wire(topic), event, payload]))
  }

  function broadcastScreen(session: Row) {
    const topic = `screen:${session.code}`
    const payload = {
      payload: session.screen,
      blackout: session.blackout,
      clip: session.clip,
      revision: session.revision,
      status: session.status,
    }
    for (const client of members(topic)) {
      if (!client.privateTopics.has(topic)) continue
      realtime.screenMessages++
      push(client, null, null, topic, 'broadcast', { type: 'broadcast', event: 'screen', payload, meta: {} })
    }
  }

  function allowed(topic: string, write: boolean): boolean {
    const colon = topic.indexOf(':')
    const kind = topic.slice(0, colon)
    const code = topic.slice(colon + 1)
    if (code.length !== 6) return false
    const session = db.sessions.find((row) => row.code === code)
    if (!session) return false
    if (kind === 'screen') return !write
    if (kind === 'remote') return session.status === 'live'
    return false
  }

  function presenceState(topic: string): Row {
    const state: Row = {}
    for (const client of members(topic)) {
      const meta = client.tracked.get(topic)
      if (meta) state[client.keys.get(topic)!] = { metas: [{ phx_ref: client.ref, ...meta }] }
    }
    return state
  }

  function decodeBinary(buffer: Buffer) {
    if (buffer.readUInt8(0) !== 3) return null
    const [joinRefLength, refLength, topicLength, eventLength, metaLength, encoding] = [1, 2, 3, 4, 5, 6].map((at) =>
      buffer.readUInt8(at),
    )
    let offset = 7
    const read = (length: number) => {
      const text = buffer.subarray(offset, offset + length).toString('utf8')
      offset += length
      return text
    }
    const joinRef = read(joinRefLength)
    const ref = read(refLength)
    const topic = read(topicLength)
    const event = read(eventLength)
    read(metaLength)
    const rest = buffer.subarray(offset)
    return { joinRef, ref, topic, event, payload: encoding === 1 ? JSON.parse(rest.toString('utf8')) : null }
  }

  function receive(client: Client, joinRef: string | null, ref: string | null, wireTopic: string, event: string, payload: Row) {
    const topic = wireTopic.replace(/^realtime:/, '')
    if (event === 'heartbeat') {
      push(client, null, ref, 'phoenix', 'phx_reply', { status: 'ok', response: {} })
      return
    }
    if (event === 'phx_join') {
      if (payload?.config?.private && !allowed(topic, false)) {
        push(client, joinRef, ref, topic, 'phx_reply', {
          status: 'error',
          response: { reason: 'Unauthorized: You do not have permissions to read from this Topic' },
        })
        return
      }
      client.topics.add(topic)
      if (payload?.config?.private) client.privateTopics.add(topic)
      realtime.joined.add(topic)
      client.keys.set(topic, payload?.config?.presence?.key || `anon-${client.ref}`)
      push(client, joinRef, ref, topic, 'phx_reply', { status: 'ok', response: { postgres_changes: [] } })
      push(client, joinRef, null, topic, 'presence_state', presenceState(topic))
      return
    }
    if (event === 'phx_leave') {
      leave(client, topic)
      push(client, joinRef, ref, topic, 'phx_reply', { status: 'ok', response: {} })
      return
    }
    if (event === 'access_token') {
      push(client, joinRef, ref, topic, 'phx_reply', { status: 'ok', response: {} })
      return
    }
    if (!client.topics.has(topic)) return
    if (event === 'presence') {
      if (payload.event === 'track') {
        client.tracked.set(topic, payload.payload)
        const joins = { [client.keys.get(topic)!]: { metas: [{ phx_ref: client.ref, ...payload.payload }] } }
        for (const other of members(topic)) push(other, null, null, topic, 'presence_diff', { joins, leaves: {} })
      }
      push(client, joinRef, ref, topic, 'phx_reply', { status: 'ok', response: {} })
      return
    }
    if (event === 'broadcast') {
      if (topic.startsWith('screen:') || !allowed(topic, true)) return
      for (const other of members(topic)) {
        if (other !== client) push(other, null, null, topic, 'broadcast', payload)
      }
    }
  }

  function leave(client: Client, topic: string) {
    const meta = client.tracked.get(topic)
    client.topics.delete(topic)
    client.privateTopics.delete(topic)
    client.tracked.delete(topic)
    if (!meta) return
    const leaves = { [client.keys.get(topic)!]: { metas: [{ phx_ref: client.ref, ...meta }] } }
    for (const other of members(topic)) push(other, null, null, topic, 'presence_diff', { joins: {}, leaves })
  }

  function handleSocket(ws: WebSocketRoute) {
    const client: Client = {
      ws,
      topics: new Set(),
      privateTopics: new Set(),
      tracked: new Map(),
      keys: new Map(),
      ref: `r${++connections}`,
    }
    clients.add(client)
    ws.onClose(() => {
      for (const topic of [...client.topics]) leave(client, topic)
      clients.delete(client)
    })
    ws.onMessage((message) => {
      if (typeof message !== 'string') {
        const decoded = decodeBinary(message)
        if (decoded) {
          receive(client, decoded.joinRef, decoded.ref, decoded.topic, 'broadcast', {
            type: 'broadcast',
            event: decoded.event,
            payload: decoded.payload,
          })
        }
        return
      }
      const [joinRef, ref, topic, event, payload] = JSON.parse(message)
      receive(client, joinRef, ref, topic, event, payload)
    })
  }

  async function install(context: BrowserContext) {
    await context.route(
      (url) => url.origin !== origin,
      (route) => {
        blocked.push(route.request().url())
        return route.abort('blockedbyclient')
      },
    )
    await context.route('https://www.youtube.com/iframe_api', (route) =>
      route.fulfill({ status: 200, contentType: 'application/javascript', body: FAKE_YOUTUBE_SCRIPT }),
    )
    await context.route(/^https:\/\/i\.ytimg\.com\/vi\/[\w-]{11}\/mqdefault\.jpg$/, (route) =>
      route.fulfill({ status: 200, contentType: 'image/gif', body: THUMBNAIL }),
    )
    await context.route(/^https:\/\/www\.youtube\.com\/oembed/, (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ width: 480, height: 270 }) }),
    )
    await context.route(
      (url) => url.origin === origin && /^\/(rest|auth|storage)\/v1\//.test(url.pathname),
      handleHttp,
    )
    await context.routeWebSocket(
      (url) => url.host === new URL(origin).host && url.pathname === '/realtime/v1/websocket',
      handleSocket,
    )
  }

  function question(quizId: string, position: number, number: number): Row {
    const category = db.categories.find((row) => row.quiz_id === quizId && row.position === position)
    return db.questions.find(
      (row) => row.quiz_id === quizId && row.category_id === (category?.id ?? null) && row.position === number,
    )!
  }

  function tieBreaker(quizId: string, number: number): Row {
    return db.questions.find((row) => row.quiz_id === quizId && row.category_id === null && row.position === number)!
  }

  return {
    install,
    db,
    objects,
    screens,
    blocked,
    realtime,
    quizByName: (name: string) => db.quizzes.find((quiz) => quiz.name === name),
    overviewOf: (quizId: string) => overview(db.quizzes.find((quiz) => quiz.id === quizId)!),
    session: () => db.sessions[0],
    question,
    tieBreaker,
    setQuestion(quizId: string, position: number, number: number, change: Row) {
      const row = question(quizId, position, number)
      Object.assign(row, change)
      row.is_complete = isComplete(row)
      touch(quizId)
    },
    setTieBreaker(quizId: string, number: number, change: Row) {
      const row = tieBreaker(quizId, number)
      Object.assign(row, change)
      row.is_complete = isComplete(row)
      touch(quizId)
    },
    setCategoryName(quizId: string, position: number, name: string) {
      db.categories.find((row) => row.quiz_id === quizId && row.position === position)!.name = name
      touch(quizId)
    },
  }
}
