// tweb'dagi chatni o'chirish oynasi o'rniga: faqat chaqirilganini yozadi.
export default async function showDeleteDialogPopup(peerId: number) { ((window as any).__tzCalls ||= []).push(['deleteDialog', peerId]); }
