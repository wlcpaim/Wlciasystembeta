export const metadata = {
  title: "WLC IA",
  description: "Agentes de IA atendendo leads em tempo real.",
};

export default function Home() {
  return (
    <iframe
      src="/cenario/index.html"
      title="WLC IA"
      className="fixed inset-0 h-full w-full border-0 bg-[#b9714a]"
    />
  );
}
