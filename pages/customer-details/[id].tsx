import CustomerDeatils from '@/components/customer/customer-details';
import Layout from '@/components/layout';
import type { NextPageWithLayout } from '@/types/page-layout';
import Seo from '@/components/seo';

const EditInvoicePage: NextPageWithLayout = () => {
  return (
    <>
      <Seo templateTitle='Edit Invoice' />
      <CustomerDeatils />
    </>
  );
};

EditInvoicePage.getLayout = (page) => <Layout>{page}</Layout>;

export default EditInvoicePage;
