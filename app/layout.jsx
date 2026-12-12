import { Martian_Mono, Unbounded } from "next/font/google";
import { SITE_TITLE } from "../lib/config";
import { WORLD_PREF } from "../lib/storage";
import "./globals.css";

const unbounded = Unbounded({ subsets: ["latin"], variable: "--font-unbounded", display: "swap" });
const martian = Martian_Mono({ subsets: ["latin"], axes: ["wdth"], variable: "--font-martian", display: "swap" });

const description = "744 hours. One countdown. An idiot in motion goes farther than a genius at rest.";

export const metadata = {
  metadataBase: new URL("https://31-days-weld.vercel.app"),
  title: SITE_TITLE,
  description,
  openGraph: { type: "website", url: "/", title: "31 days to tomorrow", description },
  twitter: { card: "summary", title: "31 days to tomorrow", description }
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#07051a",
  colorScheme: "dark"
};

// Applies the saved world before first paint so its colours never flash; React leaves the attribute alone.
const applyWorld = "try{var w=JSON.parse(localStorage.getItem(" + JSON.stringify(WORLD_PREF) + "));if(w==='desert'||w==='glacier')document.documentElement.dataset.world=w}catch(e){}";

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={unbounded.variable + " " + martian.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: applyWorld }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
