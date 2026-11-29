import { redirect } from "next/navigation";

/**
 * Private ERP portal: there is no public storefront. The proxy already routes "/" by session cookie;
 * this is the fallback if the proxy is bypassed.
 */
export default function Home() {
  redirect("/erp/login");
}
