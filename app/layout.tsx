import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "냠냠 학습지 스튜디오",
  description: "텍스트 하나로 완성하는 나만의 초등 학습지",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ko"><body>{children}</body></html>;
}
