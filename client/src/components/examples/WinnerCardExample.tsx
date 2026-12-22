import WinnerCard from "../WinnerCard";

export default function WinnerCardExample() {
  return (
    <div className="w-80 space-y-3">
      <WinnerCard 
        winner={{ numero: 3, nome: "Bernardo Soares Nascimento" }} 
        order={1}
        isLatest
      />
      <WinnerCard 
        winner={{ numero: 1, nome: "Alexandre Pontes Silva Junior" }} 
        order={2}
      />
    </div>
  );
}
