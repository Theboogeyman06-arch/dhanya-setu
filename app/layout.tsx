import type { Metadata } from "next"
import { Geist, Geist_Mono, Noto_Sans_Kannada } from "next/font/google"

import "./globals.css"
import { ThemeProvider } from "@/components/theme-provider"
import { TooltipProvider } from "@/components/ui/tooltip"
import { getLocale } from "@/lib/i18n/server"
import { cn } from "@/lib/utils"

const geist = Geist({
  subsets: ["latin"],
  variable: "--font-sans",
})

const notoSansKannada = Noto_Sans_Kannada({
  subsets: ["kannada", "latin"],
  variable: "--font-kannada",
})

const fontMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
})

export const metadata: Metadata = {
  title: "FoodTrace — Agricultural Procurement Transparency Platform",
  description:
    "Independent, multi-crop agricultural procurement transparency, verifiable weighing & quality records, and payment accountability for Karnataka.",
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const locale = await getLocale()

  return (
    <html
      lang={locale}
      suppressHydrationWarning
      className={cn(
        "antialiased",
        geist.variable,
        notoSansKannada.variable,
        fontMono.variable,
        "font-sans"
      )}
    >
      <body>
        <ThemeProvider>
          <TooltipProvider>{children}</TooltipProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
