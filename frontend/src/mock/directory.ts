import { PROCUREMENT_FROM_API } from "@/config/env";
import { loadedCollection } from "@/mock/loaded-collections";
import type { SupplierAccountDemo, SupplierBase } from "@/mock/types";

/**
 * Fictional supplier directory shared by every module. The Suppliers module
 * enriches these records (documents, eligibility, participation, ratings).
 * All companies, people, TINs and addresses are invented sample data.
 */
export const SUPPLIERS: SupplierBase[] = [
  { id: "sup-mayon", name: "Mayon Medical Supplies Corporation", tradeName: "Mayon Medical", tin: "008-412-775-000", address: "Unit 3, Pacific Mall Annex, Rizal Street", city: "Legazpi City", province: "Albay", category: "Medical Equipment", lineOfBusiness: "Distribution of hospital and laboratory equipment", status: "approved", philgepsRef: "PG-2014-0038127", contactName: "Ricardo Llanes", contactPosition: "Sales Manager", email: "bids@mayonmedical.example", phone: "+63 52 555 0181", registeredAt: "2021-03-15" },
  { id: "sup-isarog", name: "Isarog Biomedical Trading", tradeName: "Isarog Biomedical", tin: "231-908-114-000", address: "44 Magsaysay Avenue", city: "Naga City", province: "Camarines Sur", category: "Medical & Surgical Supplies", lineOfBusiness: "Medical consumables, PPE and linen", status: "approved", philgepsRef: "PG-2016-0051902", contactName: "Maricel Obien", contactPosition: "Proprietor", email: "procurement@isarogbiomed.example", phone: "+63 54 555 0132", registeredAt: "2020-08-04" },
  { id: "sup-bicoldx", name: "Bicol Diagnostics Solutions, Inc.", tradeName: "BicolDx", tin: "455-120-639-000", address: "2F Centro Business Park, Panganiban Drive", city: "Naga City", province: "Camarines Sur", category: "Laboratory Equipment & Reagents", lineOfBusiness: "Clinical laboratory analyzers, reagents and service", status: "approved", philgepsRef: "PG-2013-0027455", contactName: "Jerome Sy", contactPosition: "Key Accounts Manager", email: "tenders@bicoldx.example", phone: "+63 54 555 0199", registeredAt: "2019-11-20" },
  { id: "sup-pacific", name: "Pacific Healthcare Distributors Co.", tradeName: "Pacific Healthcare", tin: "007-883-210-000", address: "88 Shaw Boulevard", city: "Pasig City", province: "Metro Manila", category: "Surgical Instruments", lineOfBusiness: "Surgical instruments and operating room equipment", status: "approved", philgepsRef: "PG-2011-0019833", contactName: "Angela Dimaculangan", contactPosition: "Government Sales Head", email: "govsales@pacifichealth.example", phone: "+63 2 555 0145", registeredAt: "2018-06-11" },
  { id: "sup-albayox", name: "Albay Oxygen and Industrial Gases, Inc.", tradeName: "AlbayOx", tin: "302-557-491-000", address: "Km 7 National Highway, Barangay Bañag", city: "Daraga", province: "Albay", category: "Medical Gases", lineOfBusiness: "Medical oxygen (liquid and cylinder) and industrial gases", status: "approved", philgepsRef: "PG-2012-0022016", contactName: "Rodel Magdaraog", contactPosition: "Operations Manager", email: "hospitalsales@albayox.example", phone: "+63 52 555 0117", registeredAt: "2017-09-01" },
  { id: "sup-tabaco", name: "Tabaco Medical Equipment Center", tradeName: "TMEC", tin: "187-640-332-000", address: "Ziga Avenue", city: "Tabaco City", province: "Albay", category: "Imaging & Biomedical Services", lineOfBusiness: "Imaging equipment, preventive maintenance and repair", status: "approved", philgepsRef: "PG-2015-0044780", contactName: "Engr. Victor Balmadrid", contactPosition: "Service Director", email: "service@tmec.example", phone: "+63 52 555 0164", registeredAt: "2020-02-17" },
  { id: "sup-legazpilinen", name: "Legazpi Hospital Linens and Garments Co.", tradeName: "LHL Garments", tin: "412-078-925-000", address: "Purok 3, Barangay Bitano", city: "Legazpi City", province: "Albay", category: "Linen & Garments", lineOfBusiness: "Hospital linen, gowns and uniforms", status: "approved", philgepsRef: "PG-2018-0063342", contactName: "Luzviminda Ranola", contactPosition: "General Manager", email: "sales@lhlgarments.example", phone: "+63 52 555 0126", registeredAt: "2022-01-24" },
  { id: "sup-caramoan", name: "Caramoan Surgical Instruments Enterprise", tradeName: "Caramoan Surgical", tin: "509-331-608-000", address: "San Roque, Highway 1", city: "Iriga City", province: "Camarines Sur", category: "Surgical Instruments", lineOfBusiness: "Surgical instruments and sterilization supplies", status: "pending", philgepsRef: "PG-2026-0102218", contactName: "Nilo Tuazon", contactPosition: "Owner", email: "caramoan.surgical@example.com", phone: "+63 54 555 0176", registeredAt: "2026-09-02" },
  { id: "sup-virac", name: "Virac Office and IT Solutions", tradeName: "VOIT Solutions", tin: "620-114-857-000", address: "San Jose Street", city: "Virac", province: "Catanduanes", category: "IT Equipment", lineOfBusiness: "Servers, storage and networking equipment", status: "returned", philgepsRef: "PG-2026-0098841", contactName: "Charmaine Tabios", contactPosition: "Business Development Officer", email: "bids@voit.example", phone: "+63 52 555 0152", registeredAt: "2026-08-19" },
  { id: "sup-bulusan", name: "Bulusan Pharma Trading", tradeName: "Bulusan Pharma", tin: "733-205-146-000", address: "Rizal Street, Barangay Pangpang", city: "Sorsogon City", province: "Sorsogon", category: "Pharmaceuticals", lineOfBusiness: "Pharmaceutical products and cold-chain logistics", status: "suspended", philgepsRef: "PG-2017-0057760", contactName: "Edwin Gamboa", contactPosition: "Managing Director", email: "tenders@bulusanpharma.example", phone: "+63 56 555 0110", registeredAt: "2019-05-06" },
];

export const SUPPLIERS_BY_ID = new Map(SUPPLIERS.map((supplier) => [supplier.id, supplier]));

/** Connected mode: the suppliers loaded from the backend (the sample directory is not used). */
export function supplierById(id: string | null | undefined): SupplierBase | undefined {
  if (!id) {
    return undefined;
  }

  if (PROCUREMENT_FROM_API) {
    const supplier = loadedCollection("suppliers").find((item) => item.id === id) as unknown as SupplierBase | undefined;

    if (supplier) {
      return supplier;
    }

    // Users who cannot see the supplier registry (accounting, inspection) still see the name carried on the contract.
    const contract = loadedCollection("contracts").find((item) => item.supplierId === id && typeof item.supplierName === "string");

    return contract ? ({ id, name: String(contract.supplierName) } as unknown as SupplierBase) : undefined;
  }

  return SUPPLIERS_BY_ID.get(id);
}

export function supplierName(id: string | null | undefined): string {
  return supplierById(id)?.name ?? "—";
}

/** One supplier-portal login per supplier (separate from staff accounts). */
export const SUPPLIER_ACCOUNTS: SupplierAccountDemo[] = [
  { id: "acct-mayon", supplierId: "sup-mayon", name: "Ricardo Llanes", position: "Sales Manager", email: "bids@mayonmedical.example" },
  { id: "acct-isarog", supplierId: "sup-isarog", name: "Maricel Obien", position: "Proprietor", email: "procurement@isarogbiomed.example" },
  { id: "acct-bicoldx", supplierId: "sup-bicoldx", name: "Jerome Sy", position: "Key Accounts Manager", email: "tenders@bicoldx.example" },
  { id: "acct-pacific", supplierId: "sup-pacific", name: "Angela Dimaculangan", position: "Government Sales Head", email: "govsales@pacifichealth.example" },
  { id: "acct-albayox", supplierId: "sup-albayox", name: "Rodel Magdaraog", position: "Operations Manager", email: "hospitalsales@albayox.example" },
  { id: "acct-tabaco", supplierId: "sup-tabaco", name: "Engr. Victor Balmadrid", position: "Service Director", email: "service@tmec.example" },
  { id: "acct-legazpilinen", supplierId: "sup-legazpilinen", name: "Luzviminda Ranola", position: "General Manager", email: "sales@lhlgarments.example" },
  { id: "acct-caramoan", supplierId: "sup-caramoan", name: "Nilo Tuazon", position: "Owner", email: "caramoan.surgical@example.com" },
  { id: "acct-virac", supplierId: "sup-virac", name: "Charmaine Tabios", position: "Business Development Officer", email: "bids@voit.example" },
  { id: "acct-bulusan", supplierId: "sup-bulusan", name: "Edwin Gamboa", position: "Managing Director", email: "tenders@bulusanpharma.example" },
];

export const SUPPLIER_ACCOUNTS_BY_ID = new Map(SUPPLIER_ACCOUNTS.map((account) => [account.id, account]));
