import { notFound } from "next/navigation";

/** Catch-all: unknown URLs render a real 404 instead of the login soft-404. */
export default function UnknownPathPage() {
  notFound();
}
