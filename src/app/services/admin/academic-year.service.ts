import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError, map, shareReplay, tap } from 'rxjs/operators';
import { API_URLS } from '../../config/api-urls';

/** Used only if the admin has not set a year. Jan–May 2027 -> "2027-28", Jun 2027 onward -> "2028-29". */
export function defaultAcademicYear(today = new Date()): string {
  const start = today.getMonth() <= 4 ? today.getFullYear() : today.getFullYear() + 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}

@Injectable({ providedIn: 'root' })
export class AcademicYearService {
  private cache$?: Observable<string>;

  constructor(private http: HttpClient) {}

  private authHeaders(): HttpHeaders {
    const token = typeof window === 'undefined' ? null : window.sessionStorage?.getItem('ubs-admin-token');
    return token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : new HttpHeaders();
  }

  get(force = false): Observable<string> {
    if (!this.cache$ || force) {
      this.cache$ = this.http.get<{ academicYear: string }>(API_URLS.academicYear.get).pipe(
        map((res) => res?.academicYear?.trim() || defaultAcademicYear()),
        catchError(() => of(defaultAcademicYear())),
        shareReplay(1),
      );
    }
    return this.cache$;
  }

  save(academicYear: string): Observable<boolean> {
    return this.http
      .post<boolean>(API_URLS.academicYear.save, { academicYear }, { headers: this.authHeaders() })
      .pipe(tap(() => (this.cache$ = undefined)));
  }
}