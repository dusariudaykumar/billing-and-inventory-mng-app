import Layout from '@/components/layout';
import type { NextPageWithLayout } from '@/types/page-layout';
import EditInvoice from '@/components/sales/edit-invoice';
import Seo from '@/components/seo';

const EditInvoicePage: NextPageWithLayout = () => {
  return (
    <>
      <Seo templateTitle='Edit Invoice' />
      <EditInvoice />
    </>
  );
};

EditInvoicePage.getLayout = (page) => <Layout>{page}</Layout>;

export default EditInvoicePage;
