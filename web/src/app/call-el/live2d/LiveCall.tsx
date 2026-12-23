import { ConversationProvider } from "@elevenlabs/react";
import { Conversation } from "./Conversation";
import { useCall } from "./useCall";
import { useElevenLine } from "./useElevenLine";

const ElevenConversation = () => {
  const call = useCall();
  const line = useElevenLine(call.events);

  return <Conversation call={call} line={line} />;
};

export const LiveCall = () => (
  <ConversationProvider>
    <ElevenConversation />
  </ConversationProvider>
);
