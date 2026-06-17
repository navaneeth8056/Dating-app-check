import EventRoom from "@/components/EventRoom";

// Per-participant event surface. The token in the URL is the credential — it's
// emailed to each registered participant and nobody else can use it.
export default function ParticipantPage({ params }: { params: { token: string } }) {
  return (
    <div className="wrap">
      <div className="brand">
        Speed<span>Date</span>
      </div>
      <EventRoom token={params.token} />
    </div>
  );
}
