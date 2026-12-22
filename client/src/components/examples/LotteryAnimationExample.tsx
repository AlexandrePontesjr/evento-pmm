import { useState } from "react";
import LotteryAnimation from "../LotteryAnimation";
import type { Participant } from "../FileUpload";

const mockParticipants = [
  { numero: 1, nome: "Alexandre Pontes Silva Junior" },
  { numero: 2, nome: "Laryssa Brandao Marinho Diniz" },
  { numero: 3, nome: "Bernardo Soares Nascimento" },
  { numero: 4, nome: "Brunno Figueira Machado Ciriaco" },
  { numero: 5, nome: "Carolina Santos Oliveira" },
];

export default function LotteryAnimationExample() {
  const [drawnNumbers, setDrawnNumbers] = useState<Set<number>>(new Set());

  const handleWinnerSelected = (winner: Participant) => {
    console.log("Winner selected:", winner);
    setDrawnNumbers(prev => new Set([...Array.from(prev), winner.numero]));
  };

  return (
    <div className="w-full max-w-2xl">
      <LotteryAnimation
        participants={mockParticipants}
        drawnNumbers={drawnNumbers}
        onWinnerSelected={handleWinnerSelected}
      />
    </div>
  );
}
