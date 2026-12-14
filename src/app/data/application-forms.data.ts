export interface ApplicationFormProgramme {
    key: string;
    title: string;
    fallbackUrl: string;
  }
  
  export const APPLICATION_FORM_PROGRAMMES: ApplicationFormProgramme[] = [
    { key: 'BD', title: 'Bachelor of Divinity (Senate)', fallbackUrl: 'assets/application-pdfs/UBS%20BD%20Application%20Form%202027-28.pdf' },
    { key: 'MTH_SENATE', title: 'Master of Theology (Senate)', fallbackUrl: 'assets/application-pdfs/UBS%20MTh%20Application%20Form%202027-28%20Senate.pdf' },
    { key: 'MTH_ATA', title: 'Master of Theology (ATA)', fallbackUrl: 'assets/application-pdfs/UBS%20MTh%20Application%20Form%202027-28%20ATA.pdf' },
    { key: 'DTH_SENATE', title: 'Doctor of Theology (Senate)', fallbackUrl: 'assets/application-pdfs/UBS%20DTh%20Application%20Form%202027-28%20Senate.pdf' },
    { key: 'CCM', title: 'Centre for Children Ministry', fallbackUrl: 'assets/application-pdfs/UBS%20CCM%20Application%20Form%202027.pdf' },
  ];