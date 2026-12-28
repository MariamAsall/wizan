import { useLocation, useNavigate } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { DEMO_USER } from "./data"
import { resetDemo } from "./adapter"

export default function DemoBanner() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  useLocation() // re-render on navigation, so the button follows the sign-in state
  const signedIn = !!localStorage.getItem("access_token")

  const enter = () => {
    localStorage.setItem("access_token", "demo")
    localStorage.setItem("refresh_token", "demo")
    localStorage.setItem("user", JSON.stringify(DEMO_USER))
    navigate("/quiz")
  }

  const reset = () => {
    resetDemo()
    localStorage.setItem("user", JSON.stringify(DEMO_USER))
    window.location.href = `${import.meta.env.BASE_URL}quiz`
  }

  return (
    <>
      <div className="h-14" />
      <div className="fixed inset-x-0 bottom-0 z-40 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 border-t border-border bg-card px-4 py-2 text-sm text-foreground">
        <span>{t("demo.notice")}</span>
        <button
          onClick={signedIn ? reset : enter}
          className="cursor-pointer rounded-full bg-primary px-4 py-1 font-medium text-primary-foreground"
        >
          {signedIn ? t("demo.reset") : t("demo.enter")}
        </button>
      </div>
    </>
  )
}
