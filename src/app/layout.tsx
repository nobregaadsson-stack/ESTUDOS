import type { Metadata, Viewport } from "next";
import { Inter, Source_Serif_4 } from "next/font/google";
import "./globals.css";
import { getUser } from "@/lib/auth";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const serif = Source_Serif_4({ subsets: ["latin"], variable: "--font-serif-law" });

export const metadata: Metadata = {
  title: { default: "🪿Concursos", template: "%s · 🪿Concursos" },
  description: "Plataforma integrada de estudos jurídicos para concursos: lei seca, questões, revisão e planejamento.",
  manifest: "/manifest.webmanifest",
};
export const viewport: Viewport = { themeColor: "#0f6e66", width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser();
  const pref = user?.theme ?? "system";
  const script = `(function(){try{var p=${JSON.stringify(pref)};var l=localStorage.getItem('lex-theme');if(p==='system'&&l)p=l;var d=p==='dark'||(p==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d);}catch(e){}})();`;
  return (
    <html lang="pt-BR" suppressHydrationWarning className={`${inter.variable} ${serif.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: script }} />
      </head>
      <body>{children}{process.env.NODE_ENV === "production" && <script dangerouslySetInnerHTML={{ __html: `if("serviceWorker" in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("/sw.js").catch(()=>{}));` }} />}</body>
    </html>
  );
}
