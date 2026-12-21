import InvoiceTemplate from '@/components/sales/view-invoice/invoice-template';
import Layout from 'components/layout';
import type { NextPageWithLayout } from '@/types/page-layout';
import Seo from 'components/seo';

const Page: NextPageWithLayout = () => {
  return (
    <>
      <Seo />
      <InvoiceTemplate />
      {/* <InvoiceTemplate /> */}
    </>
  );
};

Page.getLayout = (page) => <Layout>{page}</Layout>;

export default Page;
