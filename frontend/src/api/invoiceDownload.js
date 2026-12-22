import api from "./axios";
export async function downloadInvoice(path, number) {
  const {data} = await api.get(path,{responseType:"blob"});
  const url = URL.createObjectURL(data);
  const link = document.createElement("a");
  link.href = url;
  link.download = number + ".pdf";
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}
