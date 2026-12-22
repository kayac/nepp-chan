import { ConversationProvider } from "@elevenlabs/react";
import { Conversation } from "./Conversation";
import { useCall } from "./useCall";
import { useElevenLine } from "./useElevenLine";

const ElevenConversation = () => {
  const call = useCall();
  const line = useElevenLine(call.events);

  return (
    <Conversation call={call} line={line}>
      <p className="px-2">本物の会話です。電話をかけると料金がかかります</p>
    </Conversation>
  );
};

export const LiveCall = () => (
  <ConversationProvider>
    <ElevenConversation />
  </ConversationProvider>
);
