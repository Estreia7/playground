/* Links that open the player's own apps with the invite ready to send. */

/** WhatsApp wants the number with its country code and digits only. */
export const whatsappLink = (phone: string, text: string) =>
  `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;

export const mailLink = (email: string, subject: string, body: string) =>
  `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

export const inviteUrl = (token: string) =>
  `${typeof window === "undefined" ? "" : window.location.origin}/padel/c/${token}`;

/** "+351 912 345 678" for a Portuguese number, the stored form otherwise. */
export function showPhone(phone: string): string {
  const m = /^\+351(\d{3})(\d{3})(\d{3})$/.exec(phone);
  return m ? `+351 ${m[1]} ${m[2]} ${m[3]}` : phone;
}
