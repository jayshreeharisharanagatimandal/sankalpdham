export const siteConfig = {
  name: "Sankalp Dham",
  /** Public address, used for link previews (WhatsApp, Facebook). Override with NEXT_PUBLIC_SITE_URL. */
  url: process.env.NEXT_PUBLIC_SITE_URL || "https://sankalpdham.vercel.app",
  /** Short line shown under the title in link previews. */
  shareTitle: "Sankalp Dham · સંકલ્પ ધામ",
  /** Name as written on the temple logo. */
  nameGujarati: "સંકલ્પ ધામ",
  temple: "Anadi Shri Krishnanarayan Mandir",
  templeGujarati: "અનાદિ શ્રીકૃષ્ણનારાયણ મંદિર",
  place: "Mota Varachha, Surat",
  placeGujarati: "મોટા વરાછા, સુરત",
  description: "Donations and expenses of Sankalp Dham, Anadi Shri Krishnanarayan Mandir, Mota Varachha, Surat.",
  logo: {
    color: "/brand/logo-color.png",
    white: "/brand/logo-white.png",
    markColor: "/brand/mark-color.png",
    markWhite: "/brand/mark-white.png",
  },
  darshan: "/brand/darshan.jpg",
} as const;
