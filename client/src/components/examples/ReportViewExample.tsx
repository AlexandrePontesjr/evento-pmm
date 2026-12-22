import ReportView from "../ReportView";

const mockParticipants = [
  { numero: 1, nome: "Alexandre Pontes Silva Junior" },
  { numero: 2, nome: "Laryssa Brandao Marinho Diniz" },
  { numero: 3, nome: "Bernardo Soares Nascimento" },
  { numero: 4, nome: "Brunno Figueira Machado Ciriaco" },
  { numero: 5, nome: "Carolina Santos Oliveira" },
];

const mockWinners = [
  { numero: 3, nome: "Bernardo Soares Nascimento" },
  { numero: 1, nome: "Alexandre Pontes Silva Junior" },
];

export default function ReportViewExample() {
  return (
    <div className="w-full">
      <ReportView
        winners={mockWinners}
        participants={mockParticipants}
        onBack={() => console.log("Back clicked")}
        onNewLottery={() => console.log("New lottery clicked")}
      />
    </div>
  );
}
