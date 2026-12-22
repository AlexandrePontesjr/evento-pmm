import ParticipantList from "../ParticipantList";

const mockParticipants = [
  { numero: 1, nome: "Alexandre Pontes Silva Junior" },
  { numero: 2, nome: "Laryssa Brandao Marinho Diniz" },
  { numero: 3, nome: "Bernardo Soares Nascimento" },
  { numero: 4, nome: "Brunno Figueira Machado Ciriaco" },
  { numero: 5, nome: "Carolina Santos Oliveira" },
];

export default function ParticipantListExample() {
  return (
    <div className="w-80">
      <ParticipantList 
        participants={mockParticipants} 
        drawnNumbers={new Set([2])}
      />
    </div>
  );
}
