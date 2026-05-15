import React, { useState } from "react";
import ReactMarkdown from "react-markdown";
import "./DealChat.css";

interface Message {
  role: string;
  content: string;
}

interface DealChatProps {
  dealId: string;
}

const DealChat: React.FC<DealChatProps> = ({ dealId }) => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [input, setInput] = useState<string>("");

  const sendPrompt = async (prompt: string) => {
    if (!dealId || !prompt) return;

    setMessages((prev) => [...prev, { role: "user", content: prompt }]);
    setIsLoading(true);

    try {
      const response = await fetch(`http://localhost:9090/api/deals/${dealId}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream",
        },
        body: JSON.stringify({ prompt }),
      });

      const reader = response.body?.getReader();
      if (!reader) return;

      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          setIsLoading(false);
          break;
        }

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        lines.forEach((line) => {
          if (line.startsWith("data:")) {
            const jsonString = line.substring(5).trim();
            if (!jsonString) return;

            try {
              const data = JSON.parse(jsonString);
              handleSSEEvent(data);
            } catch {
              console.warn("Skipping incomplete JSON:", jsonString);
            }
          }
        });
      }
    } catch (error) {
      console.error("Error connecting to SSE:", error);
      setIsLoading(false);
    }
  };

  const handleSSEEvent = (data: any) => {
    const { author, content, actions, finishReason } = data;
    let text = "";

    // Collect text from content.parts
    if (content?.parts) {
      text = content.parts
        .map((part: any) => {
          // Skip functionCall placeholders to avoid duplicate summaries
          if (part.functionCall) return "";
          if (part.text) return part.text;
          if (part.functionResponse?.response?.result)
            return part.functionResponse.response.result;
          return "";
        })
        .filter(Boolean)
        .join(" ");
    }

    // Merge stateDelta into the same text block
    if (actions?.stateDelta) {
      Object.entries(actions.stateDelta).forEach(([key, value]) => {
        if (key.includes("completeness")) {
          text += `\n\n⚠️ **Completeness Issues**\n${value}`;
        } else if (key.includes("deal_info")) {
          text += `\n\n📋 **Deal Summary**\n${value}`;
        } else {
          text += `\n${value}`;
        }
      });
    }

    if (text) {
      setMessages((prev) => {
        const lastMessage = prev[prev.length - 1];
        if (lastMessage && lastMessage.role === "conflict_officer_assistant") {
          // Avoid duplicates
          if (lastMessage.content.includes(text.trim())) {
            return prev;
          }
          const updated = [...prev];
          updated[updated.length - 1] = {
            ...lastMessage,
            content: `${lastMessage.content}\n${text}`,
          };
          return updated;
        }
        return [
          ...prev,
          { role: author || "conflict_officer_assistant", content: text },
        ];
      });
    }

    if (finishReason === "STOP") {
      setIsLoading(false);
    }
  };

  const getRoleIcon = (role: string) => {
    switch (role) {
      case "user":
        return "👤";
      case "conflict_officer_assistant":
        return "🤖";
      default:
        return "💬";
    }
  };

  return (
    <div className="deal-chat">
      <div className="messages-container">
        {messages.map((message, index) => (
          <div key={index} className={`message ${message.role}`}>
            <div className="message-label">
              {getRoleIcon(message.role)} {message.role.toUpperCase()}
            </div>
            <div className="message-content">
              <ReactMarkdown>{message.content}</ReactMarkdown>
            </div>
          </div>
        ))}

        {isLoading && (
          <div className="typing-indicator">
            <span>🤖 Bot is typing...</span>
          </div>
        )}
      </div>

      <div className="chat-actions">
        <button onClick={() => sendPrompt(`Summarize the deal ${dealId}`)}>
          Summarize the Deal
        </button>
        <button
          onClick={() =>
            sendPrompt(`Find the deal completeness check issues ${dealId}`)
          }
        >
          Find Completeness Issues
        </button>
      </div>

      <div className="chat-input">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Type your own prompt..."
        />
        <button
          onClick={() => {
            sendPrompt(input);
            setInput("");
          }}
        >
          Send
        </button>
      </div>
    </div>
  );
};

export default DealChat;
