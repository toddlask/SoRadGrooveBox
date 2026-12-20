import type { Metadata } from "next"
import { Barlow_Condensed, Russo_One } from "next/font/google"

import "./globals.css"

const brand = Russo_One({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-brand",
  fallback: ["Arial Black", "Impact", "sans-serif"],
})

const silk = Barlow_Condensed({
  weight: ["500", "600", "700"],
  subsets: ["latin"],
  variable: "--font-silk",
  fallback: ["Arial Narrow", "Helvetica Neue", "sans-serif"],
})

export const metadata: Metadata = {
  title: "SoRad Groovebox",
  description:
    "Interactive 4-rack SoRad Groovebox hardware UI with Dark and Silver finishes.",
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${brand.variable} ${silk.variable}`}>
      <body>{children}</body>
    </html>
  )
}
