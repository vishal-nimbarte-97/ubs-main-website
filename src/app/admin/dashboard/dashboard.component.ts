import { Component, Inject, OnInit, PLATFORM_ID } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DomSanitizer } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { QuillModule, QuillModules } from 'ngx-quill';
import { LiveStatusService } from '../../services/dashboard/live-status.service';
import { AuthService } from '../../services/auth/auth.service';
import { SiteContentService } from '../../services/admin/site-content.service';
import { AcademicYearService, defaultAcademicYear } from '../../services/admin/academic-year.service';
import {
  AdminContentService,
  AdmissionsConfig,
  BannerItem,
  GalleryItem,
  GALLERY_EVENT_CATEGORY,
  NotificationItem,
  PeopleProfile,
  PublicationItem,
  SiteConfig,
  TuitionFeeRow,
  FACULTY_DEPARTMENTS,
  sortDepartments,
  StaffProfile
} from '../../services/admin/admin-content.service';
import { AdminShellComponent } from './components/admin-shell/admin-shell.component';
import { AdminSidebarComponent, AdminSidebarItem } from './components/admin-sidebar/admin-sidebar.component';
import { LiveBroadcastComponent } from './components/live-broadcast/live-broadcast.component';
import { AlumniAdminComponent } from './components/alumni-admin/alumni-admin.component';
import { SafeRichTextPipe, sanitizeRichTextHtml } from '../../shared/pipes/safe-rich-text.pipe';

import { Observable, forkJoin, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

type SectionId =
  | 'overview'
  | 'live'
  | 'updates'
  | 'banners'
  | 'site-config'
  | 'people'
  | 'alumni'
  | 'tuition'
  | 'admissions'
  | 'publications'
  | 'gallery'
  | 'community'
  | 'student-zone'
  | 'staff'
  | 'visitors'
  | 'academic-year';

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    QuillModule,
    SafeRichTextPipe,
    AdminShellComponent,
    AdminSidebarComponent,
    LiveBroadcastComponent,
    AlumniAdminComponent,
  ],
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.scss'],
})
export class DashboardComponent implements OnInit {
  readonly notificationEditorModules: QuillModules = {
    toolbar: [
      [{ header: [1, 2, 3, false] }],
      [{ size: ['small', false, 'large', 'huge'] }],
      [{ font: [] }],
      ['bold', 'italic', 'underline'],
      [{ list: 'ordered' }, { list: 'bullet' }],
      [{ align: [] }],
      [{ color: [] }],
      ['link'],
      ['clean'],
    ],
  };
  readonly notificationEditorFormats = [
    'header',
    'size',
    'font',
    'bold',
    'italic',
    'underline',
    'list',
    'align',
    'color',
    'link',
  ];

  isLive = false;
  sidebarOpen = false;
  announcements: string[] = [];
  banners: BannerItem[] = [];
  notifications: NotificationItem[] = [];
  notificationError = '';
  peopleError = '';
  publicationError = '';
  people: PeopleProfile[] = [];
  tuitionRows: TuitionFeeRow[] = [];
  admissions: AdmissionsConfig = {
    programmeType: 'residential',
    academicYear: '2026-27',
    fees: [],
    deadlines: [],
    contacts: [],
  };
  publications: PublicationItem[] = [];
  gallery: GalleryItem[] = [];
  readonly otherGalleryCategoryValue = '__other_gallery_category__';
  selectedGalleryCategory = '';
  customGalleryCategory = '';
  galleryUploadPreviews: { fileName: string; imageUrl: string }[] = [];
  galleryError = '';
  gallerySaving = false;
  newGalleryEvent = { title: '', description: '' };
  galleryEventUploadPreviews: { fileName: string; imageUrl: string }[] = [];
  galleryEventError = '';
  galleryEventSaving = false;

  academicYearValue = '';
academicYearMessage = '';
academicYearError = '';

  get galleryCategoryOptions(): string[] {
    return Array.from(
      new Set([
        'Campus',
        'Learning',
        'Heritage',
        'People',
        ...this.gallery
          .map((item) => item.category.trim())
          .filter(
            (category) =>
              category &&
              category !== this.otherGalleryCategoryValue &&
              category !== GALLERY_EVENT_CATEGORY,
          ),
      ]),
    );
  }

  get galleryGroups(): { category: string; items: GalleryItem[] }[] {
    const groups = new Map<string, GalleryItem[]>();
    this.gallery
      .filter((item) => item.category.trim() !== GALLERY_EVENT_CATEGORY)
      .forEach((item) => {
        const category = item.category.trim() || 'Campus';
        groups.set(category, [...(groups.get(category) ?? []), item]);
      });

    return Array.from(groups, ([category, items]) => ({ category, items }));
  }

  get galleryEventGroups(): {
    title: string;
    description: string;
    items: GalleryItem[];
  }[] {
    const groups = new Map<string, GalleryItem[]>();
    this.gallery
      .filter((item) => item.category.trim() === GALLERY_EVENT_CATEGORY)
      .forEach((item) => {
        groups.set(item.title, [...(groups.get(item.title) ?? []), item]);
      });

    return Array.from(groups, ([title, items]) => ({
      title,
      description: items[0]?.altText ?? '',
      items,
    }));
  }

  studentZone: GalleryItem[] = [];
  communityImages: GalleryItem[] = [];

  editingTuitionId: number | null = null;

  siteConfig: SiteConfig = {
    admissionsEmail: '',
    registrarEmail: '',
    principalEmail: '',
    libraryEmail: '',
    supportPhone: '',
    youtubeChannelUrl: '',
  };

  newNotification: NotificationItem = {
    title: '',
    description: '',
    link: '',
    imageUrl: '',
    isActive: true,
    type: 'announcement',
  };

  newBanner: BannerItem = {
    title: '',
    description: '',
    imageUrl: '',
    link: '',
    isActive: true,
  };
  bannerImageUrls: string[] = [];
  bannerFileNames: string[] = [];
  bannerError = '';
  bannerSaving = false;

  newPerson: PeopleProfile = {
    name: '',
    designation: '',
    category: 'principal',
    imageUrl: '',
    quote: '',
    bio: '',
    isActive: true,
    email: '',
    department: '',
    qualificationTitle: '',
    qualification: [],
    specialization: [],
    books: [],
    research: [],
    articles: [],
    journals: [],
    pdfPath: '',
  };

  facultyQualificationText = '';
  facultySpecializationText = '';
  facultyBooksText = '';
  facultyResearchText = '';
  facultyArticlesText = '';
  facultyJournalsText = '';
  facultyTypeSelection = '';
  editingFacultyId: number | null = null;
  facultyPdfFileName = '';
  facultyPdfError = '';
  publicationPdfFileName = '';
  publicationPdfError = '';

  facultyDepartmentOptions = [...FACULTY_DEPARTMENTS];
  customFacultyType = '';

  newTuitionRow: TuitionFeeRow = {
    programmeType: 'residential',
    course: '',
    singleStudent: '',
    marriedStudentWithQuarters: '',
    english: '',
    hindi: '',
    marathi: '',
    academicYear: '2026-27',
    isActive: true,
  };

  newPublication: PublicationItem = {
    title: '',
    description: '',
    status: 'Draft',
    category: 'Research',
    coverImageUrl: '',
    pdfPath: '',
    publishedDate: new Date().toISOString().slice(0, 10),
    link: '',
    isFeatured: false,
    isActive: true,
  };

  newGalleryItem: GalleryItem = {
    title: '',
    category: 'Campus',
    imageUrl: '',
    altText: '',
    isActive: true,
  };

  communityName = '';
  communityImageUrls: string[] = [];
  communityTypeSelection = '';
  customCommunityType = '';
  communityTypeOptions = [
    'Prayer Committee',
    'Missionary Project Committee',
    'Social and Cultural Committee',
    'Handicraft Committee',
    'Literary, Debate, and Publication Committee',
    'Service Committee',
    'Sports and Games Committee',
    'Missionary Conference Committee',
    'Campus Care Committee',
    'Days of Challenge Committee',
  ];

  private emptyStaff(): StaffProfile {
    return { name: '', designation: '', department: '', imageUrl: '', isActive: true };
  }
  

  staff: StaffProfile[] = [];
  staffError = '';
  staffSaving = false;
  editingStaffId: number | null = null;
  staffImageFileName = '';
  newStaff: StaffProfile = this.emptyStaff();

  sections: AdminSidebarItem[] = [
    // { id: 'overview', label: 'Overview', icon: 'fa-gauge-high' },
    { id: 'live', label: 'Live Broadcast', icon: 'fa-video' },
    { id: 'updates', label: 'Updates', icon: 'fa-bell' },
    { id: 'banners', label: 'Banners', icon: 'fa-images' },
    // { id: 'site-config', label: 'Site Config', icon: 'fa-gear' },
    { id: 'people', label: 'People', icon: 'fa-user' },
    { id: 'staff', label: 'Staff', icon: 'fa-users' },
    { id: 'alumni', label: 'Alumni', icon: 'fa-user-graduate' },
    { id: 'tuition', label: 'Tuition', icon: 'fa-indian-rupee-sign' },
    { id: 'admissions', label: 'Admissions', icon: 'fa-clipboard-check' },
    { id: 'publications', label: 'Publications', icon: 'fa-book' },
    { id: 'gallery', label: 'Gallery', icon: 'fa-images' },
    { id: 'community', label: 'Community', icon: 'fa-people-group' },
    // { id: 'student-zone', label: 'Student Zone', icon: 'fa-school' },
    { id: 'visitors', label: 'Visitors', icon: 'fa-chart-line' },
    { id: 'academic-year', label: 'Academic Year', icon: 'fa-calendar-days' },
  ];

  activeSection: SectionId = 'live';

  constructor(
    private liveService: LiveStatusService,
    private auth: AuthService,
    private router: Router,
    private siteContent: SiteContentService,
    private adminContent: AdminContentService,
    private sanitizer: DomSanitizer,
    private academicYearService: AcademicYearService,
    @Inject(PLATFORM_ID) private platformId: object,
  ) {}

  ngOnInit(): void {
    this.liveService.getStatus().subscribe((res) => (this.isLive = res.isLive));
    this.refreshContent();
    this.loadBackendContent();
  }

  get currentSectionLabel(): string {
    return this.sections.find((s) => s.id === this.activeSection)?.label ?? '';
  }

  setSection(id: SectionId): void {
    this.activeSection = id;
    this.sidebarOpen = false;
    if (id === 'visitors') this.loadVisitorCount();
  }

  onSidebarSelect(id: string): void {
    this.setSection(id as SectionId);
  }

  refreshContent(): void {
    this.announcements = this.siteContent.getAnnouncements();
  }

  loadBackendContent(): void {
    this.adminContent.getLiveStatus().subscribe((res) => {
      this.isLive = !!res.isLive;
    });

    this.adminContent.getSiteConfig().subscribe((res) => {
      this.siteConfig = res;
    });

    this.adminContent.getNotifications().subscribe((res) => {
      this.notifications = res;
    });

    this.adminContent.getBanners().subscribe({
      next: (res) => {
        this.banners = res;
      },
      error: () => {
        this.bannerError = 'Unable to load banners. Please try again.';
      },
    });

    forkJoin([this.adminContent.getPeople(), this.adminContent.getFaculty()]).subscribe(([people, faculty]) => {
           this.people = [...people.filter((p) => p.category !== 'faculty'), ...faculty];
          });

          this.adminContent.getTuitionRows().subscribe((res) => {
            this.tuitionRows = res.map((r) => this.normalizeTuitionRow(r));
          });

    this.adminContent.getAdmissions().subscribe((res) => {
      this.admissions = res;
    });

    this.adminContent.getPublications().subscribe((res) => {
      this.publications = res;
    });

    this.adminContent.getGalleryItems().subscribe((res) => {
      this.gallery = res;
    });

    this.adminContent.getStudentZoneItems().subscribe((res) => {
      this.studentZone = res;
      this.communityImages = res.filter(
        (item) => item.category === 'UBSSF Community',
      );
    });

    this.adminContent.getStaff().subscribe((res) => (this.staff = res));
    this.loadAcademicYear();
  }

  get academicYearOptions(): string[] {
    const first = Number(defaultAcademicYear().slice(0, 4)) - 1;
    return [0, 1, 2, 3].map((i) => `${first + i}-${String((first + i + 1) % 100).padStart(2, '0')}`);
  }
  
  loadAcademicYear(): void {
    this.academicYearService.get(true).subscribe((year) => (this.academicYearValue = year));
  }
  
  saveAcademicYear(): void {
    this.academicYearMessage = '';
    this.academicYearError = '';
    this.academicYearService.save(this.academicYearValue).subscribe({
      next: () => (this.academicYearMessage = `Website now shows ${this.academicYearValue}.`),
      error: (err) => (this.academicYearError = err?.error?.message || 'Could not save the academic year.'),
    });
  }

  toggleLive(): void {
    this.liveService.setStatus(!this.isLive).subscribe((res) => {
      this.isLive = res.isLive;
    });
  }

  saveSiteConfig(): void {
    this.adminContent.saveSiteConfig(this.siteConfig).subscribe((res) => {
      this.siteConfig = res;
    });
  }

  saveNotification(): void {
    if (!this.newNotification.title.trim()) return;

    this.notificationError = '';
    const payload: NotificationItem = {
      ...this.newNotification,
      description: sanitizeRichTextHtml(
        this.newNotification.description,
        this.sanitizer,
        this.platformId,
      ),
      type: this.newNotification.type ?? 'announcement',
    };

    this.adminContent.saveNotification(payload).subscribe(() => {
      this.adminContent.getNotifications().subscribe((notifications) => {
        this.notifications = notifications;
      });
      this.newNotification = {
        title: '',
        description: '',
        link: '',
        imageUrl: '',
        isActive: true,
        type: 'announcement',
      };
    }, () => {
      this.notificationError = 'Unable to save update. Please try again.';
    });
  }

  deleteNotification(index: number): void {
    const item = this.notifications[index];
    this.notificationError = '';
    this.adminContent.deleteNotification(item.id).subscribe(() => {
      this.notifications = this.notifications.filter((_, i) => i !== index);
    }, () => {
      this.notificationError = 'Unable to remove update. Please try again.';
    });
  }

  async onBannerSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    this.bannerError = '';

    if (!files.length) {
      return;
    }

    if (files.some((file) => !file.type.startsWith('image/'))) {
      this.bannerError = 'Please select image files only.';
      input.value = '';
      return;
    }

    input.value = '';

    try {
      const imageUrls = await Promise.all(
        files.map(
          (file) =>
            new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => {
                if (typeof reader.result === 'string') {
                  resolve(reader.result);
                } else {
                  reject(new Error(`Unable to read ${file.name}.`));
                }
              };
              reader.onerror = () => reject(new Error(`Unable to read ${file.name}.`));
              reader.readAsDataURL(file);
            }),
        ),
      );

      this.bannerImageUrls = [...this.bannerImageUrls, ...imageUrls];
      this.bannerFileNames = [...this.bannerFileNames, ...files.map((file) => file.name)];
    } catch (error) {
      this.bannerError =
        error instanceof Error ? error.message : 'The selected images could not be read.';
    }
  }

  removeBannerImage(index: number): void {
    this.bannerImageUrls = this.bannerImageUrls.filter((_, imageIndex) => imageIndex !== index);
    this.bannerFileNames = this.bannerFileNames.filter((_, fileIndex) => fileIndex !== index);
    this.bannerError = '';
  }

  saveBanner(): void {
    if (!this.bannerImageUrls.length) {
      this.bannerError = 'Upload at least one image before saving the banners.';
      return;
    }

    this.bannerSaving = true;
    const description = sanitizeRichTextHtml(
      this.newBanner.description,
      this.sanitizer,
      this.platformId,
    );
    forkJoin(
      this.bannerImageUrls.map((imageUrl) =>
        this.adminContent.saveBanner({ ...this.newBanner, description, imageUrl }),
      ),
    ).subscribe({
      next: (savedBanners) => {
        this.banners = [...savedBanners, ...this.banners];
        this.newBanner = {
          title: '',
          description: '',
          imageUrl: '',
          link: '',
          isActive: true,
        };
        this.bannerImageUrls = [];
        this.bannerFileNames = [];
        this.bannerError = '';
        this.bannerSaving = false;
      },
      error: () => {
        this.bannerError = 'Unable to save banner images. Please try again.';
        this.bannerSaving = false;
      },
    });
  }

  deleteBanner(index: number): void {
    const banner = this.banners[index];
    this.adminContent.deleteBanner(banner.id).subscribe({
      next: () => {
        this.banners = this.banners.filter((_, bannerIndex) => bannerIndex !== index);
        this.bannerError = '';
      },
      error: () => {
        this.bannerError = 'Unable to remove banner. Please try again.';
      },
    });
  }

  private parseTextList(value: string): string[] {
    return value
      .split(/\r?\n/)
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
  }

  private isBlankRichText(html?: string | null): boolean {
    const text = (html ?? '').replace(/<[^>]*>/g, '').replace(/&nbsp;/gi, ' ').trim();
    return !text || /^[-–—.•\s]*$/.test(text);
  }

  private resetFacultyTextFields(): void {
    this.facultyQualificationText = '';
    this.facultySpecializationText = '';
    this.facultyBooksText = '';
    this.facultyResearchText = '';
    this.facultyArticlesText = '';
    this.facultyJournalsText = '';
  }

  savePerson(): void {
    if (!this.newPerson.name.trim() || !this.newPerson.designation.trim()) return;

    this.peopleError = '';
    const facultyDepartment =
      this.facultyTypeSelection === 'other'
        ? this.customFacultyType.trim()
        : this.facultyTypeSelection;

    const quote = this.isBlankRichText(this.newPerson.quote)
      ? ''
      : sanitizeRichTextHtml(this.newPerson.quote, this.sanitizer, this.platformId);

    const person: PeopleProfile = {
      ...this.newPerson,
      quote,
      // For faculty, the "Additional designations" editor is saved as additionalDesignation.
      // Without this, edits made while updating a faculty were ignored.
      additionalDesignation:
        this.newPerson.category === 'faculty' ? quote : this.newPerson.additionalDesignation,
      bio: sanitizeRichTextHtml(this.newPerson.bio, this.sanitizer, this.platformId),
      category: this.newPerson.category || 'principal',
      department:
        this.newPerson.category === 'faculty'
          ? facultyDepartment
          : this.newPerson.department,
      qualification:
        this.newPerson.category === 'faculty'
          ? this.parseTextList(this.facultyQualificationText)
          : this.newPerson.qualification ?? [],
      specialization:
        this.newPerson.category === 'faculty'
          ? this.parseTextList(this.facultySpecializationText)
          : this.newPerson.specialization ?? [],
      books:
        this.newPerson.category === 'faculty'
          ? this.parseTextList(this.facultyBooksText)
          : this.newPerson.books ?? [],
      research:
        this.newPerson.category === 'faculty'
          ? this.parseTextList(this.facultyResearchText)
          : this.newPerson.research ?? [],
      articles:
        this.newPerson.category === 'faculty'
          ? this.parseTextList(this.facultyArticlesText)
          : this.newPerson.articles ?? [],
      journals:
        this.newPerson.category === 'faculty'
          ? this.parseTextList(this.facultyJournalsText)
          : this.newPerson.journals ?? [],
    };

    const save$ = person.category === 'faculty'
      ? this.editingFacultyId !== null
        ? this.adminContent.updateFaculty({ ...person, id: this.editingFacultyId })
        : this.adminContent.saveFaculty(person)
      : this.adminContent.savePerson(person);

    save$.subscribe((res) => {
      if (this.editingFacultyId !== null) {
        this.people = this.people.map((item) => item.id === this.editingFacultyId ? res : item);
      } else if (res.category === 'faculty') {
        this.people = [...this.people, res]; // new faculty goes last, same as in the database
      } else {
        this.people = [res, ...this.people];
      }
      this.editingFacultyId = null;
      this.newPerson = {
        name: '',
        designation: '',
        category: 'principal',
        imageUrl: '',
        quote: '',
        bio: '',
        isActive: true,
        email: '',
        department: '',
        qualificationTitle: '',
        qualification: [],
        specialization: [],
        books: [],
        research: [],
        articles: [],
        journals: [],
        pdfPath: '',
      };
      this.resetFacultyTextFields();
      this.facultyTypeSelection = '';
      this.customFacultyType = '';
      this.facultyPdfFileName = '';
      this.facultyPdfError = '';
    }, () => {
      this.peopleError = 'Unable to save this profile. Please try again.';
    });
  }

  editFaculty(person: PeopleProfile): void {
    if (person.id === undefined) return;

    this.peopleError = '';
    this.adminContent.getFacultyById(person.id).subscribe((faculty) => {
      this.editingFacultyId = person.id ?? null;
      this.newPerson = {
        ...this.newPerson,
        ...faculty,
        category: 'faculty',
        quote: faculty.additionalDesignation ?? '',
      };
      this.facultyTypeSelection = this.facultyDepartmentOptions.includes(faculty.department ?? '')
        ? faculty.department ?? ''
        : faculty.department
          ? 'other'
          : '';
      this.customFacultyType = this.facultyTypeSelection === 'other'
        ? faculty.department ?? ''
        : '';
      this.facultyQualificationText = (faculty.qualification ?? []).join('\n');
      this.facultySpecializationText = (faculty.specialization ?? []).join('\n');
      this.facultyBooksText = (faculty.books ?? []).join('\n');
      this.facultyResearchText = (faculty.research ?? []).join('\n');
      this.facultyArticlesText = (faculty.articles ?? []).join('\n');
      this.facultyJournalsText = (faculty.journals ?? []).join('\n');
      this.facultyPdfFileName = '';
      this.facultyPdfError = '';
      this.activeSection = 'people';
    }, () => {
      this.peopleError = 'Unable to load this faculty profile. Please try again.';
    });
  }

  cancelFacultyEdit(): void {
    this.editingFacultyId = null;
    this.newPerson = {
      name: '',
      designation: '',
      category: 'principal',
      imageUrl: '',
      quote: '',
      bio: '',
      isActive: true,
      email: '',
      department: '',
      qualificationTitle: '',
      qualification: [],
      specialization: [],
      books: [],
      research: [],
      articles: [],
      journals: [],
      pdfPath: '',
    };
    this.resetFacultyTextFields();
    this.facultyTypeSelection = '';
    this.customFacultyType = '';
    this.facultyPdfFileName = '';
    this.facultyPdfError = '';
  }

  deletePerson(index: number): void {
    const item = this.people[index];
    this.peopleError = '';
    const delete$ = item.category === 'faculty'
      ? this.adminContent.deleteFaculty(item.id)
      : this.adminContent.deletePerson(item.id);

    delete$.subscribe(() => {
      this.people = this.people.filter((_, i) => i !== index);
    }, () => {
      this.peopleError = 'Unable to remove this profile. Please try again.';
    });
  }

  // ---------------- Faculty grouping & reordering ----------------

  private facultyDept(p: PeopleProfile): string {
    return (p.department ?? '').trim() || 'Faculty';
  }

  get otherPeople(): PeopleProfile[] {
    return this.people.filter((p) => p.category !== 'faculty');
  }

  get facultyGroups(): { department: string; items: PeopleProfile[] }[] {
    const groups = new Map<string, PeopleProfile[]>();
    this.people
      .filter((p) => p.category === 'faculty')
      .forEach((p) => {
        const dept = this.facultyDept(p);
        groups.set(dept, [...(groups.get(dept) ?? []), p]);
      });
    return sortDepartments(Array.from(groups.keys())).map((department) => ({
      department,
      items: groups.get(department)!,
    }));
  }

  canMoveFaculty(item: PeopleProfile, direction: -1 | 1): boolean {
    const dept = this.facultyDept(item);
    const group = this.people.filter(
      (p) => p.category === 'faculty' && this.facultyDept(p) === dept,
    );
    const pos = group.indexOf(item);
    const target = pos + direction;
    return pos !== -1 && target >= 0 && target < group.length;
  }

  moveFaculty(item: PeopleProfile, direction: -1 | 1): void {
    if (!this.canMoveFaculty(item, direction)) return;

    const dept = this.facultyDept(item);
    const sameDept = this.people
      .map((row, index) => ({ row, index }))
      .filter((x) => x.row.category === 'faculty' && this.facultyDept(x.row) === dept);

    const pos = sameDept.findIndex((x) => x.row === item);
    const a = sameDept[pos].index;
    const b = sameDept[pos + direction].index;

    const previous = this.people;
    const rows = [...this.people];
    [rows[a], rows[b]] = [rows[b], rows[a]];
    this.people = rows;
    this.peopleError = '';

    const ids = rows
      .filter((r) => r.category === 'faculty' && r.id != null)
      .map((r) => r.id!);

    this.adminContent.reorderFaculty(ids).subscribe({
      error: () => {
        this.people = previous; // revert if the save fails
        this.peopleError = 'Unable to save the new order. Please try again.';
      },
    });
  }

  private normalizeTuitionRow(row: TuitionFeeRow): TuitionFeeRow {
    return {
      ...row,
      programmeType: row.programmeType ?? 'residential',
      course: row.course || row.programmeName || '',
      singleStudent: row.singleStudent ?? row.mainCampus ?? '',
      marriedStudentWithQuarters: row.marriedStudentWithQuarters ?? row.onlineCampus ?? '',
      english: row.english ?? '',
      hindi: row.hindi ?? '',
      marathi: row.marathi ?? '',
    };
  }

  private emptyTuitionRow(): TuitionFeeRow {
    return {
      programmeType: 'residential',
      course: '',
      singleStudent: '',
      marriedStudentWithQuarters: '',
      english: '',
      hindi: '',
      marathi: '',
      academicYear: '2026-27',
      isActive: true,
    };
  }
  
  saveTuitionRow(): void {
    const courseName = (this.newTuitionRow.course ?? '').trim();
    if (!courseName) return;
  
    const type = this.newTuitionRow.programmeType ?? 'residential';
    const isResidential = type === 'residential';
    const r = this.newTuitionRow;
  
    const payload: TuitionFeeRow = {
      programmeType: type,
      course: courseName,
      programmeName: courseName,
      academicYear: r.academicYear ?? '2026-27',
      isActive: true,
  
      singleStudent: isResidential ? r.singleStudent ?? '' : '',
      marriedStudentWithQuarters: isResidential ? r.marriedStudentWithQuarters ?? '' : '',
      english: isResidential ? '' : r.english ?? '',
      hindi: isResidential ? '' : r.hindi ?? '',
      marathi: isResidential ? '' : r.marathi ?? '',
  
      // legacy mapping
      mainCampus: isResidential ? r.singleStudent ?? '' : r.english ?? '',
      onlineCampus: isResidential ? r.marriedStudentWithQuarters ?? '' : r.hindi ?? '',
      extension: isResidential ? '' : r.marathi ?? '',
    };
  
    if (this.editingTuitionId !== null) {
      // UPDATE
      this.adminContent
        .updateTuitionRow({ ...payload, id: this.editingTuitionId })
        .subscribe((res) => {
          this.tuitionRows = this.tuitionRows.map((row) =>
            row.id === this.editingTuitionId ? this.normalizeTuitionRow(res) : row,
          );
          this.cancelTuitionEdit();
        });
      return;
    }
  
    // INSERT (new rows are added at the end, matching the SP)
    this.adminContent.saveTuitionRow(payload).subscribe((res) => {
      this.tuitionRows = [...this.tuitionRows, this.normalizeTuitionRow(res)];
      this.newTuitionRow = this.emptyTuitionRow();
    });
  }
  
  editTuitionRow(item: TuitionFeeRow): void {
    this.editingTuitionId = item.id ?? null;
    this.newTuitionRow = { ...item };
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  
  cancelTuitionEdit(): void {
    this.editingTuitionId = null;
    this.newTuitionRow = this.emptyTuitionRow();
  }
  
  // Move a row up (-1) or down (+1) within its own programme type
  canMoveTuition(item: TuitionFeeRow, direction: -1 | 1): boolean {
    const group = this.tuitionRows.filter((r) => r.programmeType === item.programmeType);
    const pos = group.indexOf(item);
    const target = pos + direction;
    return pos !== -1 && target >= 0 && target < group.length;
  }
  
  moveTuitionRow(item: TuitionFeeRow, direction: -1 | 1): void {
    if (!this.canMoveTuition(item, direction)) return;
  
    const sameType = this.tuitionRows
      .map((row, index) => ({ row, index }))
      .filter((x) => x.row.programmeType === item.programmeType);
  
    const pos = sameType.findIndex((x) => x.row === item);
    const a = sameType[pos].index;
    const b = sameType[pos + direction].index;
  
    const previous = this.tuitionRows;
    const rows = [...this.tuitionRows];
    [rows[a], rows[b]] = [rows[b], rows[a]];
    this.tuitionRows = rows;
  
    this.adminContent
      .reorderTuitionRows(rows.map((r) => r.id!))
      .subscribe({ error: () => (this.tuitionRows = previous) }); // revert if the save fails
  }

  deleteTuitionRow(index: number): void {
    const item = this.tuitionRows[index];
    this.adminContent.deleteTuitionRow(item.id).subscribe(() => {
      this.tuitionRows = this.tuitionRows.filter((_, i) => i !== index);
    });
  }

  saveAdmissions(): void {
    this.adminContent.saveAdmissions(this.admissions).subscribe((res) => {
      this.admissions = res;
    });
  }

  addAdmissionFee(): void {
    this.admissions.fees = [...this.admissions.fees, { label: '', value: '' }];
  }

  removeAdmissionFee(index: number): void {
    this.admissions.fees = this.admissions.fees.filter((_, i) => i !== index);
  }

  addAdmissionDeadline(): void {
    this.admissions.deadlines = [...this.admissions.deadlines, { programme: '', date: '' }];
  }

  removeAdmissionDeadline(index: number): void {
    this.admissions.deadlines = this.admissions.deadlines.filter((_, i) => i !== index);
  }

  addAdmissionContact(): void {
    this.admissions.contacts = [...this.admissions.contacts, { label: '', email: '' }];
  }

  removeAdmissionContact(index: number): void {
    this.admissions.contacts = this.admissions.contacts.filter((_, i) => i !== index);
  }

  savePublication(): void {
    if (!this.newPublication.title.trim()) return;

    this.publicationError = '';
    const publication: PublicationItem = {
      ...this.newPublication,
      description: sanitizeRichTextHtml(
        this.newPublication.description,
        this.sanitizer,
        this.platformId,
      ),
    };
    this.adminContent.savePublication(publication).subscribe((res) => {
      this.publications = [res, ...this.publications];
      this.newPublication = {
        title: '',
        description: '',
        status: 'Draft',
        category: 'Research',
        coverImageUrl: '',
        pdfPath: '',
        publishedDate: new Date().toISOString().slice(0, 10),
        link: '',
        isFeatured: false,
        isActive: true,
      };
      this.publicationPdfFileName = '';
      this.publicationPdfError = '';
    }, () => {
      this.publicationError = 'Unable to save publication. Please try again.';
    });
  }

  deletePublication(index: number): void {
    const item = this.publications[index];
    this.publicationError = '';
    this.adminContent.deletePublication(item.id).subscribe(() => {
      this.publications = this.publications.filter((_, i) => i !== index);
    }, () => {
      this.publicationError = 'Unable to remove publication. Please try again.';
    });
  }

  onImageSelected(
    event: Event,
    target: 'person' | 'publication' | 'student-zone' | 'notification',
  ): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];

    if (!file) {
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;

      if (target === 'person') {
        this.newPerson.imageUrl = dataUrl;
      } else if (target === 'publication') {
        this.newPublication.coverImageUrl = dataUrl;
      } else if (target === 'notification') {
        this.newNotification.imageUrl = dataUrl;
      } else {
        this.newGalleryItem.imageUrl = dataUrl;
      }
    };

    reader.readAsDataURL(file);
    input.value = '';
  }

  onGalleryImagesSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';
  
    if (!files.length) return;
    const nonImages = files.filter((file) => !file.type.startsWith('image/'));
    if (nonImages.length) {
      this.galleryError = `Only image files can be added. Please remove: ${nonImages
        .map((file) => file.name)
        .join(', ')}.`;
      return;
    }
  
    this.galleryError = '';
    this.buildGalleryPreviews(files)
      .then((previews) => {
        this.galleryUploadPreviews = [...this.galleryUploadPreviews, ...previews];
      })
      .catch((error: Error) => {
        this.galleryError = error.message;
      });
  }
  
  onGalleryEventImagesSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';
  
    if (!files.length) return;
    const nonImages = files.filter((file) => !file.type.startsWith('image/'));
    if (nonImages.length) {
      this.galleryEventError = `Only image files can be added. Please remove: ${nonImages
        .map((file) => file.name)
        .join(', ')}.`;
      return;
    }
  
    this.galleryEventError = '';
    this.buildGalleryPreviews(files)
      .then((previews) => {
        this.galleryEventUploadPreviews = [...this.galleryEventUploadPreviews, ...previews];
      })
      .catch((error: Error) => {
        this.galleryEventError = error.message;
      });
  }

  removeGalleryEventUpload(index: number): void {
    this.galleryEventUploadPreviews =
      this.galleryEventUploadPreviews.filter((_, i) => i !== index);
  }

  removeGalleryUpload(index: number): void {
    this.galleryUploadPreviews = this.galleryUploadPreviews.filter(
      (_, i) => i !== index,
    );
  }

  onFacultyPdfSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    this.facultyPdfError = '';

    if (!file) {
      return;
    }

    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      this.facultyPdfError = 'Please select a PDF file.';
      input.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        this.facultyPdfError = 'The selected PDF could not be read.';
        return;
      }

      this.newPerson.pdfPath = reader.result;
      this.facultyPdfFileName = file.name;
    };
    reader.onerror = () => {
      this.facultyPdfError = 'The selected PDF could not be read.';
    };
    reader.readAsDataURL(file);
    input.value = '';
  }

  onPublicationPdfSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    this.publicationPdfError = '';

    if (!file) {
      return;
    }

    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      this.publicationPdfError = 'Please select a PDF file.';
      input.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        this.publicationPdfError = 'The selected PDF could not be read.';
        return;
      }

      this.newPublication.pdfPath = reader.result;
      this.publicationPdfFileName = file.name;
    };
    reader.onerror = () => {
      this.publicationPdfError = 'The selected PDF could not be read.';
    };
    reader.readAsDataURL(file);
    input.value = '';
  }

  clearPublicationPdf(): void {
    this.newPublication.pdfPath = '';
    this.publicationPdfFileName = '';
    this.publicationPdfError = '';
  }

  clearFacultyPdf(): void {
    this.newPerson.pdfPath = '';
    this.facultyPdfFileName = '';
    this.facultyPdfError = '';
  }

  onCommunityImagesSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);

    files.forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        this.communityImageUrls = [
          ...this.communityImageUrls,
          reader.result as string,
        ];
      };
      reader.readAsDataURL(file);
    });

    input.value = '';
  }

  removeCommunityImage(index: number): void {
    this.communityImageUrls = this.communityImageUrls.filter(
      (_, imageIndex) => imageIndex !== index,
    );
  }

  saveCommunity(): void {
    const name =
      this.communityTypeSelection === 'other'
        ? this.customCommunityType.trim()
        : this.communityTypeSelection || this.communityName.trim();
    if (!name || !this.communityImageUrls.length) return;

    const requests = this.communityImageUrls.map((imageUrl) =>
      this.adminContent.saveStudentZoneItem({
        title: name,
        category: 'UBSSF Community',
        imageUrl,
        altText: `${name} community image`,
        isActive: true,
      }),
    );

    forkJoin(requests).subscribe((savedItems) => {
      this.communityImages = [...savedItems, ...this.communityImages];
      this.studentZone = [...savedItems, ...this.studentZone];
      this.communityName = '';
      this.communityImageUrls = [];
      this.communityTypeSelection = '';
      this.customCommunityType = '';
    });
  }

  deleteCommunityImage(index: number): void {
    const item = this.communityImages[index];
    this.adminContent.deleteStudentZoneItem(item.id).subscribe(() => {
      this.communityImages = this.communityImages.filter((_, i) => i !== index);
      this.studentZone = this.studentZone.filter((candidate) => candidate.id !== item.id);
    });
  }

  saveGalleryItem(): void {
    const typed =
      this.selectedGalleryCategory === this.otherGalleryCategoryValue
        ? this.customGalleryCategory.trim()
        : this.selectedGalleryCategory.trim();
  
    if (!typed) {
      this.galleryError =
        this.selectedGalleryCategory === this.otherGalleryCategoryValue
          ? 'Enter a name for your custom gallery category.'
          : 'Choose a gallery category.';
      return;
    }
    if (typed.toLowerCase() === GALLERY_EVENT_CATEGORY.toLowerCase()) {
      this.galleryError = 'That category name is reserved. Please choose a different name.';
      return;
    }
    if (!this.galleryUploadPreviews.length) {
      this.galleryError = 'Choose at least one image to add to this category.';
      return;
    }
  
    // "campus" -> "Campus": reuse the existing spelling instead of creating a duplicate group
    const category =
      this.galleryCategoryOptions.find((c) => c.toLowerCase() === typed.toLowerCase()) ?? typed;
  
    const requestedTitle = this.newGalleryItem.title.trim();
    const requestedAltText = this.newGalleryItem.altText.trim();
    const previews = this.galleryUploadPreviews;
  
    const payloads: GalleryItem[] = previews.map((image) => {
      const fileTitle = image.fileName
        .replace(/\.[^.]+$/, '')
        .replace(/[_-]+/g, ' ')
        .trim();
      const title = previews.length === 1 && requestedTitle ? requestedTitle : fileTitle;
  
      return {
        title: title || 'Gallery image',
        category,
        imageUrl: image.imageUrl,
        altText: requestedAltText || title || 'UBS gallery image',
        isActive: true,
      };
    });
  
    this.galleryError = '';
    this.gallerySaving = true;
  
    this.saveAllGalleryItems(payloads).subscribe(({ results, firstError }) => {
      const saved = results.filter((r): r is GalleryItem => r !== null);
      const failedPreviews = previews.filter((_, i) => results[i] === null);
  
      this.gallery = [...saved, ...this.gallery];
      if (saved.length) {
        this.selectedGalleryCategory = category;
        this.customGalleryCategory = '';
      }
  
      // keep only the failed images in the upload box, so "Save" again retries just those
      this.galleryUploadPreviews = failedPreviews;
  
      if (failedPreviews.length) {
        this.galleryError =
          `${saved.length} saved, ${failedPreviews.length} failed` +
          (firstError ? ` (${firstError})` : '') +
          '. The failed images are still in the upload box. Click save again to retry them.';
      } else {
        this.newGalleryItem = { title: '', category, imageUrl: '', altText: '', isActive: true };
      }
      this.gallerySaving = false;
    });
  }

  saveGalleryEvent(): void {
    const title = this.newGalleryEvent.title.trim();
    const description = this.newGalleryEvent.description.trim();
    if (!title || !description) {
      this.galleryEventError = 'Enter an event title and description.';
      return;
    }
    if (!this.galleryEventUploadPreviews.length) {
      this.galleryEventError = 'Choose at least one event image.';
      return;
    }
  
    const previews = this.galleryEventUploadPreviews;
    const payloads: GalleryItem[] = previews.map((image) => ({
      title,
      category: GALLERY_EVENT_CATEGORY,
      imageUrl: image.imageUrl,
      altText: description,
      isActive: true,
    }));
  
    this.galleryEventError = '';
    this.galleryEventSaving = true;
  
    this.saveAllGalleryItems(payloads).subscribe(({ results, firstError }) => {
      const saved = results.filter((r): r is GalleryItem => r !== null);
      const failedPreviews = previews.filter((_, i) => results[i] === null);
  
      this.gallery = [...saved, ...this.gallery];
      this.galleryEventUploadPreviews = failedPreviews;
  
      if (failedPreviews.length) {
        this.galleryEventError =
          `${saved.length} saved, ${failedPreviews.length} failed` +
          (firstError ? ` (${firstError})` : '') +
          '. The failed photos are still in the upload box. Click save again to retry them.';
      } else {
        this.newGalleryEvent = { title: '', description: '' };
      }
      this.galleryEventSaving = false;
    });
  }

  deleteGalleryItem(index: number): void {
    const item = this.gallery[index];
    this.adminContent.deleteGalleryItem(item.id).subscribe({
      next: () => {
        this.gallery = this.gallery.filter((_, i) => i !== index);
      },
      error: () => {
        const errorMessage = 'Unable to remove this gallery item. Please try again.';
        if (item.category.trim() === GALLERY_EVENT_CATEGORY) {
          this.galleryEventError = errorMessage;
        } else {
          this.galleryError = errorMessage;
        }
      },
    });
  }

  saveStudentZoneItem(): void {
    if (!this.newGalleryItem.title.trim() || !this.newGalleryItem.imageUrl.trim()) return;

    const studentZoneItem: GalleryItem = {
      ...this.newGalleryItem,
      category: 'Student Zone',
    };

    this.adminContent.saveStudentZoneItem(studentZoneItem).subscribe((res) => {
      this.studentZone = [res, ...this.studentZone];
      this.newGalleryItem = {
        title: '',
        category: 'Campus',
        imageUrl: '',
        altText: '',
        isActive: true,
      };
    });
  }

  deleteStudentZoneItem(index: number): void {
    const item = this.studentZone[index];
    this.adminContent.deleteStudentZoneItem(item.id).subscribe(() => {
      this.studentZone = this.studentZone.filter((_, i) => i !== index);
    });
  }

  logout(): void {
    this.auth.logout();
    this.router.navigate(['/admin/login']);
  }


  private readFileAsDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () =>
        typeof reader.result === 'string'
          ? resolve(reader.result)
          : reject(new Error(`Unable to read ${file.name}.`));
      reader.onerror = () => reject(new Error(`Unable to read ${file.name}.`));
      reader.readAsDataURL(file);
    });
  }
  
  // Resize to max 1920px and re-encode as JPEG (about 5 MB photo -> 300-600 KB)
  private async compressImage(file: File, maxSize = 1920, quality = 0.82): Promise<string> {
    // keep GIFs untouched so animations survive
    if (file.type === 'image/gif') return this.readFileAsDataUrl(file);
  
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
  
      img.onload = () => {
        URL.revokeObjectURL(url);
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
  
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error(`Unable to process ${file.name}.`));
          return;
        }
        ctx.fillStyle = '#ffffff'; // transparent PNGs become white instead of black
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
  
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error(`Unable to read ${file.name}.`));
      };
      img.src = url;
    });
  }
  
  private buildGalleryPreviews(files: File[]): Promise<{ fileName: string; imageUrl: string }[]> {
    return Promise.all(
      files.map(async (file) => ({
        fileName: file.name,
        imageUrl: await this.compressImage(file),
      })),
    );
  }
  
  // Saves every item; one failure never cancels the others.
  private saveAllGalleryItems(
    payloads: GalleryItem[],
  ): Observable<{ results: (GalleryItem | null)[]; firstError: string }> {
    let firstError = '';
    return forkJoin(
      payloads.map((payload) =>
        this.adminContent.saveGalleryItem(payload).pipe(
          catchError((err: { error?: { message?: string } }) => {
            firstError ||= err?.error?.message ?? '';
            return of(null);
          }),
        ),
      ),
    ).pipe(map((results) => ({ results, firstError })));
  }

  get staffDepartmentOptions(): string[] {
    return Array.from(new Set(this.staff.map((s) => s.department.trim()).filter(Boolean)));
  }
  
  get staffGroups(): { department: string; items: StaffProfile[] }[] {
    const groups = new Map<string, StaffProfile[]>();
    this.staff.forEach((s) => {
      const dept = s.department.trim() || 'Staff';
      groups.set(dept, [...(groups.get(dept) ?? []), s]);
    });
    return Array.from(groups, ([department, items]) => ({ department, items }));
  }

  async onStaffImageSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    this.staffError = '';
    if (!file) return;
  
    if (!file.type.startsWith('image/')) {
      this.staffError = 'Please select an image file.';
      return;
    }
    try {
      this.newStaff.imageUrl = await this.compressImage(file);
      this.staffImageFileName = file.name;
    } catch (e) {
      this.staffError = e instanceof Error ? e.message : 'The selected image could not be read.';
    }
  }
  
  clearStaffImage(): void {
    this.newStaff.imageUrl = '';
    this.staffImageFileName = '';
  }
  
  saveStaff(): void {
    const s = this.newStaff;
    if (!s.name.trim() || !s.designation.trim() || !s.department.trim()) {
      this.staffError = 'Name, designation and department are required.';
      return;
    }
  
    this.staffError = '';
    this.staffSaving = true;
    const payload: StaffProfile = {
      ...s,
      name: s.name.trim(),
      designation: s.designation.trim(),
      department: s.department.trim(),
    };
  
    const save$ = this.editingStaffId !== null
      ? this.adminContent.updateStaff({ ...payload, id: this.editingStaffId })
      : this.adminContent.saveStaff(payload);
  
    save$.subscribe({
      next: (res) => {
        this.staff = this.editingStaffId !== null
          ? this.staff.map((item) => (item.id === this.editingStaffId ? res : item))
          : [...this.staff, res]; // new staff goes last, same as in the database
        this.cancelStaffEdit();
        this.staffSaving = false;
      },
      error: (err) => {
        this.staffError = err?.error?.message || 'Unable to save this staff member. Please try again.';
        this.staffSaving = false;
      },
    });
  }
  
  editStaff(item: StaffProfile): void {
    this.editingStaffId = item.id ?? null;
    this.newStaff = { ...item };
    this.staffImageFileName = '';
    this.staffError = '';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  
  cancelStaffEdit(): void {
    this.editingStaffId = null;
    this.newStaff = this.emptyStaff();
    this.staffImageFileName = '';
    this.staffError = '';
  }
  
  deleteStaff(item: StaffProfile): void {
    this.staffError = '';
    this.adminContent.deleteStaff(item.id).subscribe({
      next: () => {
        this.staff = this.staff.filter((s) => s.id !== item.id);
        if (this.editingStaffId === item.id) this.cancelStaffEdit();
      },
      error: () => (this.staffError = 'Unable to remove this staff member. Please try again.'),
    });
  }
  
  // Move up (-1) / down (+1) within the same department
  canMoveStaff(item: StaffProfile, direction: -1 | 1): boolean {
    const group = this.staff.filter((s) => s.department === item.department);
    const pos = group.indexOf(item);
    const target = pos + direction;
    return pos !== -1 && target >= 0 && target < group.length;
  }
  
  moveStaff(item: StaffProfile, direction: -1 | 1): void {
    if (!this.canMoveStaff(item, direction)) return;
  
    const sameDept = this.staff
      .map((row, index) => ({ row, index }))
      .filter((x) => x.row.department === item.department);
  
    const pos = sameDept.findIndex((x) => x.row === item);
    const a = sameDept[pos].index;
    const b = sameDept[pos + direction].index;
  
    const previous = this.staff;
    const rows = [...this.staff];
    [rows[a], rows[b]] = [rows[b], rows[a]];
    this.staff = rows;
    this.staffError = '';
  
    this.adminContent.reorderStaff(rows.map((r) => r.id!)).subscribe({
      error: () => {
        this.staff = previous; // revert if the save fails
        this.staffError = 'Unable to save the new order. Please try again.';
      },
    });
  }

  visitorCount: number | null = null;
visitorError = '';

loadVisitorCount(): void {
  this.visitorError = '';
  this.adminContent.getVisitorCount().subscribe({
    next: (count) => (this.visitorCount = count),
    error: () => (this.visitorError = 'Unable to load the visitor count. Please try again.'),
  });
}
}