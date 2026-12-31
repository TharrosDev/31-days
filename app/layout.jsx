import { Mona_Sans } from "next/font/google";
import { SITE_TITLE } from "../lib/config";
import { WORLD_PREF } from "../lib/storage";
import "./globals.css";

const mona = Mona_Sans({ subsets: ["latin"], axes: ["wdth"], variable: "--font-mona", display: "swap" });

const description = "744 hours. One countdown. An idiot in motion goes farther than a genius at rest.";

export const metadata = {
  metadataBase: new URL("https://31-days-theta.vercel.app"),
  title: SITE_TITLE,
  description,
  openGraph: { type: "website", url: "/", title: "31 days to tomorrow", description },
  twitter: { card: "summary_large_image", title: "31 days to tomorrow", description }
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0d0d0c",
  colorScheme: "dark"
};

// Applies the saved colours before first paint so they never flash; React leaves the attribute alone.
const applyWorld = "try{var w=JSON.parse(localStorage.getItem(" + JSON.stringify(WORLD_PREF) + "));if(w==='desert'||w==='glacier')document.documentElement.dataset.world=w}catch(e){}";

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={mona.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: applyWorld }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
