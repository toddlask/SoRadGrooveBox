import type { Metadata } from "next"
import { Geist } from "next/font/google"

import "./globals.css"

const sans = Geist({
  subsets: ["latin"],
  variable: "--font-sans",
})

export const metadata: Metadata = {
  title: "SoRad Groovebox",
  description: "Dark 4-track SoRad Groovebox UI for drums, bass, and two synths.",
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={sans.variable}>
      <body>{children}</body>
    </html>
  )
}
