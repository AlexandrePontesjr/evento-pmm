import FileUpload, { type Participant } from "../FileUpload";

export default function FileUploadExample() {
  const handleParticipantsLoaded = (participants: Participant[]) => {
    console.log("Participants loaded:", participants);
  };

  return <FileUpload onParticipantsLoaded={handleParticipantsLoaded} />;
}
