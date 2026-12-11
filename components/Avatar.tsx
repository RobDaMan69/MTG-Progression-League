/** A player's profile picture (Magic card art), or their initial if they haven't picked one. */
export default function Avatar({ art, name, size = 40 }: { art?: string | null; name: string; size?: number }) {
  const style = { width: size, height: size, fontSize: size * 0.45 };
  return art ? (
    <img className="avatar" src={art} alt="" style={style} />
  ) : (
    <span className="avatar blank" style={style} aria-hidden>
      {(name.trim()[0] ?? '?').toUpperCase()}
    </span>
  );
}
