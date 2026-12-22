import { useEffect, useMemo, useRef, useState } from "react";
import { MAX_WORDS_LENGTH } from "../api";
import type { CallEvents, CallLine } from "./callLine";
import type { CallState } from "./callState";
import { type AskEmotion, judgeFace } from "./judgeFace";
import { PAUSE_MS, type ReplyTiming } from "./replyTiming";
import type { ReplyLine, TalkLine } from "./talkLines";
import { useEmotion } from "./useEmotion";

interface Reply extends ReplyTiming {
  phase: "waiting" | "speaking" | "ended";
  caller: string;
}

interface Call {
  line: CallLine;
  connected: boolean;
  replies: Reply[];
  lines: TalkLine[];
  /** 音は届いたが、全文がまだの返事 */
  awaitingText?: Reply;
  pause?: { at: number; timer: ReturnType<typeof setTimeout> };
  caller: string;
  callerAnswered: boolean;
}

const now = () => performance.now();

const wordsFrom = (text: string) => text.slice(-MAX_WORDS_LENGTH) || undefined;

const speakingReply = ({ replies }: Call) => {
  const last = replies.at(-1);
  return last?.phase === "speaking" ? last : undefined;
};

const noteReply = (
  { lines }: Call,
  reply: Reply,
  change: Partial<
    Pick<ReplyLine, "clock" | "spoken" | "text" | "interruptedAt">
  >,
) => {
  const line = lines.find(
    (line) => line.from === "reply" && line.reply === reply,
  );
  if (line) Object.assign(line, change);
};

const addReply = (call: Call, phase: Reply["phase"]) => {
  const reply: Reply = {
    id: call.replies.length + 1,
    phase,
    caller: call.caller,
  };
  call.replies.push(reply);
  call.lines.push({
    id: call.lines.length + 1,
    from: "reply",
    at: now(),
    clock: Date.now(),
    spoken: phase === "speaking",
    reply,
  });
  call.callerAnswered = true;
  return reply;
};

const endReply = (reply: Reply, at: number, cut: boolean) => {
  reply.phase = "ended";
  reply.endedAt = at;
  reply.cut = cut;
};

export const useCall = (ask?: AskEmotion) => {
  const [state, setState] = useState<CallState>("idle");
  const [answering, setAnswering] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lines, setLines] = useState<TalkLine[]>([]);
  const { motion, express, stop: relax } = useEmotion();
  const current = useRef<Call | null>(null);
  const currentAsk = useRef(ask);

  useEffect(() => {
    currentAsk.current = ask;
  }, [ask]);

  const { begin, end, events } = useMemo(() => {
    const publish = (call: Call) => {
      const timings = call.replies.map(
        ({ caller: _, phase: __, ...timing }): ReplyTiming => timing,
      );
      setLines(
        call.lines
          .map((line) =>
            line.from === "caller"
              ? line
              : {
                  ...line,
                  at: line.reply.soundAt ?? line.at,
                  reply: timings[line.reply.id - 1],
                },
          )
          .sort((a, b) => a.at - b.at),
      );
    };

    const show = (reply: Reply) => {
      express(reply.face ?? "calm");
      if (reply.face) reply.shownAt = now();
    };

    const clearPause = (call: Call) => {
      clearTimeout(call.pause?.timer);
      call.pause = undefined;
    };

    const startSpeaking = (call: Call) => {
      const last = call.replies.at(-1);
      const textCameFirst = last?.phase === "waiting";
      const reply = textCameFirst ? last : addReply(call, "waiting");
      reply.phase = "speaking";
      reply.soundAt = now();
      noteReply(call, reply, { spoken: true, clock: Date.now() });
      if (!textCameFirst) call.awaitingText = reply;
      setState("speaking");
      show(reply);
      publish(call);
    };

    const finishSpeaking = (call: Call) => {
      const reply = speakingReply(call);
      if (!reply) return;
      // 途切れたまま終われば、話し終わったのは音が途切れたとき
      endReply(reply, call.pause?.at ?? now(), !call.pause);
      clearPause(call);
      relax();
      setState("listening");
      publish(call);
    };

    const cutReply = (call: Call) => {
      const last = call.replies.at(-1);
      if (last?.phase !== "waiting") {
        finishSpeaking(call);
        // 割り込んだことばは、割り込みの知らせより先に届くことがある
        setAnswering(!call.callerAnswered);
        return;
      }
      endReply(last, now(), true);
      setAnswering(false);
      publish(call);
    };

    const judge = async (call: Call, reply: Reply, text: string) => {
      const face = await judgeFace(
        { caller: wordsFrom(reply.caller), reply: wordsFrom(text) },
        currentAsk.current,
      );
      if (current.current !== call) return;
      reply.face = face;
      if (reply.phase === "speaking") show(reply);
      publish(call);
    };

    const hearCaller = (call: Call, text: string) => {
      call.lines.push({
        id: call.lines.length + 1,
        from: "caller",
        at: now(),
        clock: Date.now(),
        text,
      });
      call.caller = call.callerAnswered ? text : `${call.caller} ${text}`;
      call.callerAnswered = false;
      if (call.awaitingText?.phase === "ended") call.awaitingText = undefined;
      setAnswering(!speakingReply(call) || call.pause !== undefined);
      publish(call);
    };

    const replyForText = (call: Call) => {
      const { awaitingText } = call;
      call.awaitingText = undefined;
      if (awaitingText) return awaitingText;
      if (call.pause) finishSpeaking(call);
      const speaking = speakingReply(call);
      if (!speaking) return addReply(call, "waiting");
      // 音が途切れずに次の返事へ移ると境目の知らせが無く、次の返事の soundAt は分からない
      endReply(speaking, now(), false);
      const next = addReply(call, "speaking");
      show(next);
      return next;
    };

    const receiveReply = (call: Call, text: string) => {
      const reply = replyForText(call);
      reply.textAt = now();
      noteReply(call, reply, { text });
      publish(call);
      if (reply.phase !== "ended") void judge(call, reply, text);
    };

    const correctReply = (call: Call, original: string, corrected: string) => {
      const line = call.lines.findLast(
        (line) => line.from === "reply" && line.text === original,
      );
      if (line?.from !== "reply" || !corrected) return;
      line.text = corrected;
      if (corrected !== original) line.original = original;
      publish(call);
    };

    const begin = (line: CallLine) => {
      const call: Call = {
        line,
        connected: false,
        replies: [],
        lines: [],
        caller: "",
        callerAnswered: true,
      };
      current.current = call;
      setError(null);
      publish(call);
      setState("connecting");
      line.dial();
    };

    const finishCall = (message?: string) => {
      const call = current.current;
      if (!call) return;
      cutReply(call);
      current.current = null;
      // つながる前の失敗でも、つなぎかけの会話を残さない
      call.line.hangUp();
      if (message) setError(message);
      setAnswering(false);
      setState("ended");
    };

    const during = (handle: (call: Call) => void) => {
      if (current.current) handle(current.current);
    };

    const events: CallEvents = {
      onConnect: () =>
        during((call) => {
          call.connected = true;
          if (!speakingReply(call)) setState("listening");
        }),
      onModeChange: ({ mode }) =>
        during((call) => {
          if (mode === "speaking") {
            clearPause(call);
            setAnswering(false);
            if (!speakingReply(call)) startSpeaking(call);
          } else if (speakingReply(call) && !call.pause) {
            const timer = setTimeout(() => finishSpeaking(call), PAUSE_MS);
            call.pause = { at: now(), timer };
          }
        }),
      onMessage: ({ role, message }) =>
        during((call) => {
          const text = message.trim();
          if (!text) return;
          if (role === "user") hearCaller(call, text);
          else receiveReply(call, text);
        }),
      onInterruption: () =>
        during((call) => {
          const reply = speakingReply(call);
          if (reply) noteReply(call, reply, { interruptedAt: now() });
          cutReply(call);
        }),
      onAgentResponseCorrection: (event) =>
        during((call) =>
          correctReply(
            call,
            event.original_agent_response.trim(),
            event.corrected_agent_response.trim(),
          ),
        ),
      onDisconnect: ({ reason, message }) =>
        finishCall(
          reason === "error"
            ? `通話が切れました（${message ?? ""}）`
            : undefined,
        ),
      // つながったあとのエラーでは、通話は切れずに続く
      onError: (message) =>
        during((call) => {
          if (call.connected) setError(message);
          else finishCall(message);
        }),
    };

    return { begin, end: () => finishCall(), events };
  }, [express, relax]);

  useEffect(
    () => () => {
      clearTimeout(current.current?.pause?.timer);
      current.current?.line.hangUp();
      current.current = null;
    },
    [],
  );

  return {
    state,
    /** 相手が話し終わってから、声が出るまで */
    answering,
    motion,
    error,
    lines,
    events,
    begin,
    end,
  };
};
