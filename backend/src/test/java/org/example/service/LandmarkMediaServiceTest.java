package org.example.service;

import org.example.entity.Landmark;
import org.example.repository.LandmarkRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.ListObjectsV2Request;
import software.amazon.awssdk.services.s3.model.ListObjectsV2Response;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.model.S3Exception;
import software.amazon.awssdk.services.s3.model.S3Object;

import java.io.IOException;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.example.TestData.landmark;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class LandmarkMediaServiceTest {

    private static final String CDN = "https://cdn.example.com";

    private S3Client s3;
    private LandmarkRepository repo;
    private LandmarkMediaService service;

    @BeforeEach
    void setUp() {
        s3 = mock(S3Client.class);
        repo = mock(LandmarkRepository.class);
        service = new LandmarkMediaService(s3, repo);
        ReflectionTestUtils.setField(service, "bucketName", "brookivka-media");
        // trailing slash on purpose: the service must normalise it
        ReflectionTestUtils.setField(service, "cdnBaseUrl", CDN + "/");
        when(repo.save(any(Landmark.class))).thenAnswer(inv -> inv.getArgument(0));
    }

    private static void assertStatus(Throwable e, HttpStatus status) {
        assertThat(e).isInstanceOf(ResponseStatusException.class);
        assertThat(((ResponseStatusException) e).getStatusCode()).isEqualTo(status);
    }

    // ------------------------------------------------------------------ upload

    @Nested
    class Upload {

        @Test
        void storesPhotoInS3UnderLandmarkPrefixAndAppendsCdnUrl() {
            Landmark l = landmark(1L, "Ратуша", 24.03, 49.84, CDN + "/landmarks/1/old.jpg");
            when(repo.findById(1L)).thenReturn(Optional.of(l));
            MockMultipartFile file = new MockMultipartFile("file", "photo.png", "image/png", new byte[]{1, 2, 3, 4});

            Landmark result = service.uploadLandmarkPhoto(1L, file);

            ArgumentCaptor<PutObjectRequest> put = ArgumentCaptor.forClass(PutObjectRequest.class);
            verify(s3).putObject(put.capture(), any(RequestBody.class));
            assertThat(put.getValue().bucket()).isEqualTo("brookivka-media");
            assertThat(put.getValue().contentType()).isEqualTo("image/png");
            assertThat(put.getValue().key()).matches("landmarks/1/[0-9a-f-]{36}\\.png");
            assertThat(put.getValue().cacheControl()).contains("max-age=31536000");

            assertThat(result.getPhotoUrls()).hasSize(2);
            assertThat(result.getPhotoUrls().get(1)).isEqualTo(CDN + "/" + put.getValue().key());
            verify(repo).save(l);
        }

        @Test
        void mapsContentTypeToExtension() {
            when(repo.findById(anyLong())).thenAnswer(inv -> Optional.of(landmark(inv.getArgument(0), "L", 0, 0)));

            service.uploadLandmarkPhoto(1L, new MockMultipartFile("f", "a", "image/jpeg", new byte[]{1}));
            service.uploadLandmarkPhoto(2L, new MockMultipartFile("f", "a", "image/webp", new byte[]{1}));

            ArgumentCaptor<PutObjectRequest> put = ArgumentCaptor.forClass(PutObjectRequest.class);
            verify(s3, times(2)).putObject(put.capture(), any(RequestBody.class));
            assertThat(put.getAllValues().get(0).key()).endsWith(".jpg");
            assertThat(put.getAllValues().get(1).key()).startsWith("landmarks/2/").endsWith(".webp");
        }

        @Test
        void initialisesMissingPhotoList() {
            Landmark l = landmark(1L, "L", 0, 0);
            l.setPhotoUrls(null);
            when(repo.findById(1L)).thenReturn(Optional.of(l));

            Landmark result = service.uploadLandmarkPhoto(1L,
                    new MockMultipartFile("f", "a.jpg", "image/jpeg", new byte[]{1}));
            assertThat(result.getPhotoUrls()).hasSize(1);
        }

        @Test
        void rejectsMissingOrEmptyFile() {
            assertThatThrownBy(() -> service.uploadLandmarkPhoto(1L, null))
                    .satisfies(e -> assertStatus(e, HttpStatus.BAD_REQUEST));
            assertThatThrownBy(() -> service.uploadLandmarkPhoto(1L,
                    new MockMultipartFile("f", "a.jpg", "image/jpeg", new byte[0])))
                    .satisfies(e -> assertStatus(e, HttpStatus.BAD_REQUEST));
            verify(s3, never()).putObject(any(PutObjectRequest.class), any(RequestBody.class));
        }

        @Test
        void rejectsUnsupportedContentTypes() {
            for (String type : new String[]{"image/gif", "application/pdf", null}) {
                MockMultipartFile f = new MockMultipartFile("f", "x", type, new byte[]{1});
                assertThatThrownBy(() -> service.uploadLandmarkPhoto(1L, f))
                        .satisfies(e -> assertStatus(e, HttpStatus.BAD_REQUEST));
            }
            verify(repo, never()).findById(anyLong());
        }

        @Test
        void unknownLandmarkIs404AndNothingIsUploaded() {
            when(repo.findById(404L)).thenReturn(Optional.empty());
            assertThatThrownBy(() -> service.uploadLandmarkPhoto(404L,
                    new MockMultipartFile("f", "a.jpg", "image/jpeg", new byte[]{1})))
                    .satisfies(e -> assertStatus(e, HttpStatus.NOT_FOUND));
            verify(s3, never()).putObject(any(PutObjectRequest.class), any(RequestBody.class));
        }

        @Test
        void unreadableFileIs500() throws IOException {
            when(repo.findById(1L)).thenReturn(Optional.of(landmark(1L, "L", 0, 0)));
            MultipartFile broken = mock(MultipartFile.class);
            when(broken.isEmpty()).thenReturn(false);
            when(broken.getContentType()).thenReturn("image/jpeg");
            when(broken.getSize()).thenReturn(10L);
            when(broken.getInputStream()).thenThrow(new IOException("disk"));

            assertThatThrownBy(() -> service.uploadLandmarkPhoto(1L, broken))
                    .satisfies(e -> assertStatus(e, HttpStatus.INTERNAL_SERVER_ERROR));
            verify(repo, never()).save(any());
        }
    }

    // ------------------------------------------------------------------ delete

    @Nested
    class Delete {

        @Test
        void deletesOneCdnPhotoFromListAndS3() {
            Landmark l = landmark(1L, "L", 0, 0, CDN + "/landmarks/1/a.jpg", CDN + "/landmarks/1/b.jpg");
            when(repo.findById(1L)).thenReturn(Optional.of(l));

            Landmark result = service.deleteLandmarkPhoto(1L, CDN + "/landmarks/1/a.jpg");

            assertThat(result.getPhotoUrls()).containsExactly(CDN + "/landmarks/1/b.jpg");
            ArgumentCaptor<DeleteObjectRequest> del = ArgumentCaptor.forClass(DeleteObjectRequest.class);
            verify(s3).deleteObject(del.capture());
            assertThat(del.getValue().bucket()).isEqualTo("brookivka-media");
            assertThat(del.getValue().key()).isEqualTo("landmarks/1/a.jpg");
        }

        @Test
        void externalPhotoIsRemovedFromListOnly() {
            Landmark l = landmark(1L, "L", 0, 0, "https://wikimedia.org/x.jpg");
            when(repo.findById(1L)).thenReturn(Optional.of(l));

            service.deleteLandmarkPhoto(1L, "https://wikimedia.org/x.jpg");

            assertThat(l.getPhotoUrls()).isEmpty();
            verify(s3, never()).deleteObject(any(DeleteObjectRequest.class));
        }

        @Test
        void unknownPhotoUrlIs404() {
            when(repo.findById(1L)).thenReturn(Optional.of(landmark(1L, "L", 0, 0, CDN + "/landmarks/1/a.jpg")));
            assertThatThrownBy(() -> service.deleteLandmarkPhoto(1L, CDN + "/landmarks/1/zzz.jpg"))
                    .satisfies(e -> assertStatus(e, HttpStatus.NOT_FOUND));
            verify(repo, never()).save(any());
        }

        @Test
        void withoutUrlDeletesAllPhotosButOnlyCdnOnesFromS3() {
            Landmark l = landmark(1L, "L", 0, 0,
                    CDN + "/landmarks/1/a.jpg", "https://other.host/b.jpg", CDN + "/landmarks/1/c.jpg");
            when(repo.findById(1L)).thenReturn(Optional.of(l));

            service.deleteLandmarkPhoto(1L, null);

            assertThat(l.getPhotoUrls()).isEmpty();
            verify(s3, times(2)).deleteObject(any(DeleteObjectRequest.class));
            verify(repo).save(l);
        }

        @Test
        void s3FailureDoesNotBreakDeletion() {
            Landmark l = landmark(1L, "L", 0, 0, CDN + "/landmarks/1/a.jpg");
            when(repo.findById(1L)).thenReturn(Optional.of(l));
            when(s3.deleteObject(any(DeleteObjectRequest.class)))
                    .thenThrow(S3Exception.builder().message("AccessDenied").build());

            Landmark result = service.deleteLandmarkPhoto(1L, CDN + "/landmarks/1/a.jpg");
            assertThat(result.getPhotoUrls()).isEmpty();
            verify(repo).save(l);
        }

        @Test
        void landmarkWithoutPhotosIsReturnedUnchanged() {
            Landmark l = landmark(1L, "L", 0, 0);
            when(repo.findById(1L)).thenReturn(Optional.of(l));
            assertThat(service.deleteLandmarkPhoto(1L, "anything")).isSameAs(l);
            verify(repo, never()).save(any());
        }

        @Test
        void unknownLandmarkIs404() {
            when(repo.findById(9L)).thenReturn(Optional.empty());
            assertThatThrownBy(() -> service.deleteLandmarkPhoto(9L, null))
                    .satisfies(e -> assertStatus(e, HttpStatus.NOT_FOUND));
        }
    }

    // ------------------------------------------------------------------ S3 listing / sync

    @Test
    void listsBucketPhotosAndBackfillsLandmarksWithoutPhotos() {
        when(s3.listObjectsV2(any(ListObjectsV2Request.class))).thenReturn(ListObjectsV2Response.builder()
                .contents(
                        S3Object.builder().key("landmarks/1/a.jpg").build(),
                        S3Object.builder().key("landmarks/1/b.jpg").build(),
                        S3Object.builder().key("landmarks/1/").build(),          // "folder" marker
                        S3Object.builder().key("landmarks/abc/x.jpg").build(),   // not a numeric id
                        S3Object.builder().key("landmarks/readme").build(),      // too short
                        S3Object.builder().key("landmarks/2/c.png").build(),
                        S3Object.builder().key("landmarks/3/d.png").build()
                ).build());

        Landmark withoutPhotos = landmark(1L, "L1", 0, 0);
        Landmark withPhotos = landmark(2L, "L2", 0, 0, "https://keep.me/1.jpg");
        when(repo.findById(1L)).thenReturn(Optional.of(withoutPhotos));
        when(repo.findById(2L)).thenReturn(Optional.of(withPhotos));
        when(repo.findById(3L)).thenReturn(Optional.empty());

        List<LandmarkMediaService.S3PhotoInfo> photos = service.listAllS3LandmarkPhotos();

        assertThat(photos).extracting(LandmarkMediaService.S3PhotoInfo::key)
                .containsExactly("landmarks/1/a.jpg", "landmarks/1/b.jpg", "landmarks/2/c.png", "landmarks/3/d.png");
        assertThat(photos.get(0).photoUrl()).isEqualTo(CDN + "/landmarks/1/a.jpg");
        assertThat(photos.get(0).landmarkId()).isEqualTo(1L);

        assertThat(withoutPhotos.getPhotoUrls())
                .containsExactly(CDN + "/landmarks/1/a.jpg", CDN + "/landmarks/1/b.jpg");
        assertThat(withPhotos.getPhotoUrls()).containsExactly("https://keep.me/1.jpg");
        verify(repo).save(withoutPhotos);
        verify(repo, never()).save(withPhotos);

        ArgumentCaptor<ListObjectsV2Request> req = ArgumentCaptor.forClass(ListObjectsV2Request.class);
        verify(s3).listObjectsV2(req.capture());
        assertThat(req.getValue().bucket()).isEqualTo("brookivka-media");
        assertThat(req.getValue().prefix()).isEqualTo("landmarks/");
    }
}
