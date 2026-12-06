export const metadata = {
  title: "WLC IA",
  description: "Agentes de IA atendendo leads em tempo real.",
};

// Landing nova (pacote do builder + behavior.js). A anterior segue em src/components/cenario (CenarioView) para voltar se precisar.
export default function Home() {
  return (
    <iframe
      src="/cenario2/index.html"
      title="Escritório virtual WLC IA"
      className="fixed inset-0 h-full w-full border-0 bg-[#111]"
    />
  );
}
