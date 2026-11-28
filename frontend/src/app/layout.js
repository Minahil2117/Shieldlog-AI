import "./globals.css";

export const metadata = {
  title: "ShieldLog | AI Harassment Triage & Evidence Vault",
  description:
    "Automated AI safety workflow that classifies online harassment, triggers SOS alerts, and builds structured evidence reports.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased text-slate-900 bg-slate-50">
        {children}
      </body>
    </html>
  );
}
