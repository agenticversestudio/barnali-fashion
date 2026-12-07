import { redirect } from "next/navigation";

/**
 * Private CRM portal: there is no public storefront. The proxy already routes "/" by session cookie;
 * this is the fallback if the proxy is bypassed.
 */
export default function Home() {
  redirect("/crm/login");
}
