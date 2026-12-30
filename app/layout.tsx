import "./style.css";
export const metadata = { title: "Alumnx Compass | Career assistant" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
