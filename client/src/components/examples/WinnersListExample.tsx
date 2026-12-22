import WinnersList from "../WinnersList";

const mockWinners = [
  { numero: 3, nome: "Bernardo Soares Nascimento" },
  { numero: 1, nome: "Alexandre Pontes Silva Junior" },
  { numero: 5, nome: "Carolina Santos Oliveira" },
];

export default function WinnersListExample() {
  return (
    <div className="w-80">
      <WinnersList winners={mockWinners} />
    </div>
  );
}
