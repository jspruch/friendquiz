import { getRouteApi, useNavigate } from '@tanstack/react-router'
import { ScreenCodePage } from './ScreenCodePage'
import { ScreenPage } from './ScreenPage'

const screenRoute = getRouteApi('/screen/$code')

export function ScreenCodeRoute() {
  const navigate = useNavigate()
  return (
    <ScreenCodePage
      onSubmit={(code) => {
        void navigate({ to: '/screen/$code', params: { code } })
      }}
    />
  )
}

export function ScreenRoute() {
  const { code } = screenRoute.useParams()
  return <ScreenPage key={code} code={code} />
}
