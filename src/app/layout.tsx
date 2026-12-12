import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, Source_Serif_4 } from "next/font/google";
import "./globals.css";
import { getUser } from "@/lib/auth";

const inter = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-inter", weight: ["400", "500", "600", "700", "800"] });
const serif = Source_Serif_4({ subsets: ["latin"], variable: "--font-serif-law" });

export const metadata: Metadata = {
  title: { default: "🪿Concursos", template: "%s · 🪿Concursos" },
  description: "Plataforma integrada de estudos jurídicos para concursos: lei seca, questões, revisão e planejamento.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon-192.png", apple: "/icon-192.png" },
};
export const viewport: Viewport = { themeColor: "#101828", width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser();
  const pref = user?.theme ?? "system";
  const script = `(function(){try{var p=${JSON.stringify(pref)};var l=localStorage.getItem('lex-theme');if(p==='system'&&l)p=l;var d=p==='dark'||(p==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d);if(localStorage.getItem('lex-side')==='mini')document.documentElement.dataset.side='mini';}catch(e){}})();`;
  return (
    <html lang="pt-BR" suppressHydrationWarning className={`${inter.variable} ${serif.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: script }} />
      </head>
      <body>{children}{process.env.NODE_ENV === "production" && <script dangerouslySetInnerHTML={{ __html: `if("serviceWorker" in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("/sw.js").catch(()=>{}));` }} />}</body>
    </html>
  );
}
