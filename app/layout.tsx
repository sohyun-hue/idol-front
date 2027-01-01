import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "별빛 우체국",
  description: "좋아하는 아이돌과 나누는 작은 이야기",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return <html lang="ko"><body>{children}</body></html>;
}
