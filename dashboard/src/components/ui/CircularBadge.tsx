import { ClockIcon } from "lucide-react";

const TEXT = "2 MIN SETUP • 2 MIN SETUP • ";

export function CircularBadge() {
  const characters = TEXT.split("");
  const totalChars = characters.length;
  const anglePerChar = 360 / totalChars;
  return (
    <div
      className="relative flex items-center justify-center w-[140px] h-[140px] md:w-[80px] md:h-[80px]"
    >
      <div className="absolute inset-0 animate-spin-slow">
        {characters.map((char, i) => (
          <span
            key={i}
            className={`absolute left-1/2 top-0
                      text-[10px] font-normal tracking-widest uppercase font-mono
                      text-[#B8B4AF]
                      -translate-x-1/2
                      rotate-[var(--char-rotate)]
                      origin-[50%_70px]
                      md:origin-[50%_40px]`}
            style={
              {
                "--char-rotate": `${i * anglePerChar}deg`,
              } as React.CSSProperties
            }
          >
            {char}
          </span>
        ))}
      </div>

      <div className="relative z-7 flex items-center justify-center">
        <ClockIcon
          className="w-6.5 h-6.5"
          style={{
            color: "#B8B4AF",
          }}
          strokeWidth={1}
        />
      </div>
    </div>
  );
}
